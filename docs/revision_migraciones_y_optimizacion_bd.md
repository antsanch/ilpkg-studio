# Revisión de Migraciones y Optimización de Base de Datos

**Proyecto:** ILPKG Studio (Interactive Lesson Package Studio)  
**Motor objetivo:** MySQL 8.0 / InnoDB  
**Fecha:** Diciembre 2026  
**Alcance:** `database/migrations/2026_*` y las consultas que las ejercitan en `app/Http/Controllers`, `app/Services` y `app/Models`.

---

## 0. Resumen

Con el volumen actual de datos no hay ningún cuello de botella grave. Pero varias tablas van a crecer sin límite (`lesson_attempts`, `attempt_responses`, `entity_version_histories`), y a ellas les faltan:

1. **Índices compuestos** que coincidan con las consultas reales.
2. **Restricciones únicas** que hoy dejan pasar **condiciones de carrera**: intentos duplicados, números de versión repetidos y tokens QR que superan su límite de usos.
3. **Proyección de columnas:** los listados cargan columnas JSON muy pesadas (borradores y snapshots) que no necesitan.

También hay un **riesgo de seguridad** en `StudioController`, fuera del tema de base de datos pero urgente (sección 7).

### Estado de las pruebas al hacer la revisión

| Suite | Resultado |
| :--- | :--- |
| `tsc --noEmit` | Sin errores |
| Vitest | 15/15 |
| PHPUnit | 21/21 (82 aserciones) |

PHPUnit se ejecutó con **SQLite en memoria**, porque el entorno no tenía MySQL. Por eso no se validó nada específico de MySQL, como el comportamiento de los `enum`, `ALTER ... AFTER` o los charsets.

> **Importante:** si las migraciones ya están aplicadas en producción, **no se deben editar las existentes**. Todos los cambios van en **migraciones nuevas**.

---

## 1. Checklist de revisión

Prioridad: 🔴 alta · 🟡 media · 🟢 baja/opcional

| # | Prio | Tabla / Archivo | Punto a revisar |
| :-: | :-: | :--- | :--- |
| 1 | 🔴 | `lesson_attempts` | Añadir índice único `(user_id, lesson_package_release_id, attempt_number)` (evita intentos duplicados y acelera la búsqueda del último intento) |
| 2 | 🔴 | `entity_version_histories` | Convertir `entity_version_histories_lookup_idx` en **único**, y calcular `version_number` dentro de una transacción con bloqueo |
| 3 | 🔴 | `qr_share_tokens` / `QrSharingService` | Hacer atómico el incremento de `uses_count` respetando `max_uses` |
| 4 | 🔴 | `LessonController::index` | No cargar `manifest_draft`, `lesson_draft` ni los snapshots del release en el listado |
| 5 | 🔴 | `LessonVersioningAndShareController::getHistory` | Paginar el historial y excluir `state_snapshot` y `diff_payload` del listado |
| 6 | 🔴 | `StudioController` | Restringir al entorno local la suplantación de usuario por `?as=` (sección 7) |
| 7 | 🟡 | `attempt_responses` | Índice `(lesson_attempt_id, checkpoint_id)`, único si solo se admite una respuesta por checkpoint |
| 8 | 🟡 | `interactive_lessons` | Índice y clave foránea `nullOnDelete` en `current_release_id`; índice en `chapter_id` |
| 9 | 🟡 | `interactive_lessons` | Mover los borradores a una tabla `interactive_lesson_drafts` |
| 10 | 🟡 | `entity_version_histories` | Eliminar el índice `(versionable_type, versionable_id)` que crea `ulidMorphs`, porque sobra |
| 11 | 🟡 | `VersionHistoryService::snapshot` | No guardar los borradores dentro de `state_snapshot` |
| 12 | 🟡 | `lesson_package_releases`, `qr_share_tokens` | Cambiar los `enum` por `string` con un Enum de PHP como cast |
| 13 | 🟡 | `StudioController.php:54` | `->first()` sin orden: el resultado no es determinista |
| 14 | 🟢 | Todas las columnas ULID | Charset `ascii` / collation `ascii_bin`, o `BINARY(16)` |
| 15 | 🟢 | `interactive_lessons` | Índice `(deleted_at, created_at)` para el listado con borrado lógico |
| 16 | 🟢 | `qr_share_tokens` | Índice en `expires_at` si se crea un job de limpieza |
| 17 | 🟢 | Migración de borradores | Comprobar la versión de MySQL del hosting por el coste de `->after()` |
| 18 | 🟢 | Tests | `php artisan schema:dump` para acelerar `RefreshDatabase` contra MySQL |

---

## 2. Índices y restricciones (integridad + velocidad)

### 2.1 `lesson_attempts`: intentos duplicados y búsqueda del último intento 🔴

**Situación actual**

- `StudioController.php:104-107`:
  ```php
  LessonAttempt::where('user_id', ...)
      ->where('lesson_package_release_id', ...)
      ->latest()->first();
  ```
  Solo existen los índices simples que crea cada clave foránea. MySQL elige uno, filtra el resto en memoria y ordena con *filesort*.
- `LessonPackageReleaseController::respondCheckpoint` usa `firstOrCreate` sobre `(user_id, interactive_lesson_id, lesson_package_release_id)` **sin índice único**. Si llegan dos respuestas a la vez (doble clic o reintento de red), se crean **dos intentos**.

**Propuesta**

```php
Schema::table('lesson_attempts', function (Blueprint $table) {
    $table->unique(
        ['user_id', 'lesson_package_release_id', 'attempt_number'],
        'lesson_attempts_user_release_attempt_unique'
    );
});
```

- Ese índice también sirve para la consulta del último intento. Basta con ordenar por `attempt_number` en lugar de `created_at`, o añadir `created_at` como cuarta columna de un índice no único.
- En el controlador, capturar `UniqueConstraintViolationException` y volver a leer el registro, o usar `createOrFirst()` (Laravel 10.20 o posterior).
- **Antes de migrar** hay que buscar duplicados que ya existan:
  ```sql
  SELECT user_id, lesson_package_release_id, attempt_number, COUNT(*)
  FROM lesson_attempts
  GROUP BY 1,2,3 HAVING COUNT(*) > 1;
  ```

### 2.2 `entity_version_histories`: números de versión repetidos 🔴

**Situación actual** (`VersionHistoryService.php:16-27`)

```php
$lastVersion = EntityVersionHistory::where(...)->max('version_number') ?? 0;
EntityVersionHistory::create([... 'version_number' => $lastVersion + 1]);
```

La lectura y la escritura no son atómicas. Dos guardados simultáneos sobre la misma lección producen **el mismo `version_number`**, y el rollback deja de ser determinista.

**Propuesta**

1. Migración: sustituir el índice por uno único.
   ```php
   Schema::table('entity_version_histories', function (Blueprint $table) {
       $table->dropIndex('entity_version_histories_lookup_idx');
       $table->unique(
           ['versionable_type', 'versionable_id', 'version_number'],
           'entity_version_histories_lookup_unique'
       );
       // ulidMorphs() ya creó este índice; el compuesto lo hace redundante (punto 10)
       $table->dropIndex(['versionable_type', 'versionable_id']);
   });
   ```
2. Servicio: calcular y crear dentro de una transacción, bloqueando la fila padre.
   ```php
   return DB::transaction(function () use ($model, ...) {
       $model->newQuery()->whereKey($model->getKey())->lockForUpdate()->first();
       $last = EntityVersionHistory::where(...)->max('version_number') ?? 0;
       return EntityVersionHistory::create([... 'version_number' => $last + 1]);
   });
   ```
   Otra opción es mantener un contador `last_version_number` en la entidad e incrementarlo con `UPDATE ... SET n = n + 1`.

### 2.3 `qr_share_tokens`: el límite de usos se puede superar 🔴

**Situación actual** (`QrSharingService.php:58-68`): primero se lee `uses_count`, luego se compara con `max_uses` y después se incrementa. Con escaneos simultáneos (una clase entera escaneando el mismo QR) se pasa del límite.

**Propuesta**: una sola sentencia condicional.

```php
$affected = QrShareToken::whereKey($token->id)
    ->where(fn ($q) => $q->whereNull('max_uses')
                         ->orWhereColumn('uses_count', '<', 'max_uses'))
    ->increment('uses_count');

abort_if($affected === 0, 403, 'Este código QR ha alcanzado su límite máximo de usos.');
```

`token` ya tiene índice único, así que la búsqueda por token es correcta. Si se programa una limpieza de tokens caducados, conviene añadir un índice en `expires_at` (punto 16).

### 2.4 `attempt_responses` 🟡

Solo existe la clave foránea `lesson_attempt_id`. Hace falta:

```php
$table->unique(['lesson_attempt_id', 'checkpoint_id']); // o ->index() si se permiten reintentos
```

Hay que decidir con el equipo pedagógico si un checkpoint fallado guarda **una fila por reintento** (usar índice normal) o **una fila que se actualiza** (usar índice único).

### 2.5 `interactive_lessons.current_release_id` y `chapter_id` 🟡

Ninguna de las dos columnas tiene índice ni clave foránea, y `with('currentRelease')` se usa en cada listado.

```php
Schema::table('interactive_lessons', function (Blueprint $table) {
    $table->foreign('current_release_id')
          ->references('id')->on('lesson_package_releases')
          ->nullOnDelete();      // las dos tablas se apuntan entre sí
    $table->index('chapter_id'); // clave foránea cuando exista la tabla de capítulos
});
```

---

## 3. Columnas JSON pesadas en consultas (mayor impacto en la velocidad que notan los usuarios)

### 3.1 Listado de lecciones: `GET /api/lessons` 🔴

`LessonController::index` hace `SELECT *` y por tanto trae `manifest_draft` y `lesson_draft` (la timeline completa) de las 20 lecciones de la página. Además, `with('currentRelease')` carga `manifest_snapshot` y `lesson_snapshot`.

```php
InteractiveLesson::query()
    ->select(['id', 'slug', 'title', 'description', 'current_release_id',
              'draft_saved_at', 'created_at', 'updated_at'])
    ->with('currentRelease:id,interactive_lesson_id,version,status,created_at')
    ->latest()
    ->paginate(20);
```

Hay que revisar que `CloudProjectsDialog.tsx` no dependa de los campos que se quitan. Si hace falta el borrador, se puede pedir con `GET /api/lessons/{id}`.

### 3.2 Historial de versiones: `GET /lessons/{id}/history` 🔴

Ahora mismo devuelve **todo** el historial con su `state_snapshot` completo y sin paginar. El tamaño de la respuesta crece con cada guardado.

```php
$lesson->versionHistories()
    ->select(['id', 'versionable_type', 'versionable_id', 'user_id',
              'action', 'summary', 'version_number', 'created_at'])
    ->with('user:id,name,email')
    ->orderByDesc('version_number')
    ->paginate(50);
```

El snapshot solo se carga al restaurar una versión, en `rollbackTo`.

### 3.3 Borradores dentro de la tabla principal 🟡

- El autoguardado (`LessonController::saveDraft`) reescribe una fila de `interactive_lessons` con JSON grande cada pocos segundos.
- Todas las lecturas de metadatos de esa tabla compiten con esas escrituras y, sin `select`, cargan los borradores.
- `VersionHistoryService::snapshot` guarda `$model->toArray()`, que **incluye los borradores**. Así, cada entrada del historial duplica la timeline (punto 11).

**Propuesta**: una tabla aparte con relación 1:1.

```php
Schema::create('interactive_lesson_drafts', function (Blueprint $table) {
    $table->foreignUlid('interactive_lesson_id')->primary()
          ->constrained()->cascadeOnDelete();
    $table->json('manifest_draft')->nullable();
    $table->json('lesson_draft')->nullable();
    $table->string('draft_package_path')->nullable();
    $table->timestamp('draft_saved_at')->nullable();
    $table->timestamps();
});
```

- La migración tiene que copiar los datos actuales y después eliminar las columnas de `interactive_lessons`.
- `draft_saved_at` puede quedarse **también** en `interactive_lessons`, porque es útil para el selector de proyectos.
- Mientras no se haga esta separación, añadir los borradores a `$hidden` en el modelo o excluirlos explícitamente en `snapshot()`.

### 3.4 Consulta sin orden 🟡

`StudioController.php:54` hace `InteractiveLesson::with(['currentRelease'])->first()` sin orden. La lección que se abre depende del orden en que MySQL devuelva las filas. Hay que usar `latest()->first()` o `latest('draft_saved_at')->first()`.

---

## 4. Tipos de columna

### 4.1 ULID 🟢

`$table->ulid()` crea `CHAR(26)` con el charset de la tabla (utf8mb4).

- En InnoDB, cada clave puede ocupar **hasta 104 bytes** en el índice, y la clave primaria se copia dentro de **todos** los índices secundarios.
- **Opción moderada:** `->charset('ascii')->collation('ascii_bin')` en las columnas ULID. Ocupan 26 bytes y se comparan byte a byte, que es más rápido.
- **Opción máxima:** `BINARY(16)` con un cast propio. Es lo más compacto, pero complica las consultas manuales, phpMyAdmin y la depuración. Solo merece la pena si `lesson_attempts` o `attempt_responses` llegan a millones de filas.
- `model_has_roles.model_id` y `model_has_permissions.model_id` (Spatie) usan `string(36)`. Funcionan, pero podrían ser `CHAR(26) ascii` para mantener la coherencia.

### 4.2 `enum` 🟡

`lesson_package_releases.status` y `qr_share_tokens.scope` son `enum`. Añadir un valor en MySQL puede obligar a reconstruir la tabla, y en SQLite (los tests) el `enum` se comporta de otra forma. Propuesta: `string(32)` con un Enum de PHP como cast.

```php
enum ReleaseStatus: string { case Active = 'active'; case Deprecated = 'deprecated'; case Archived = 'archived'; }
// en el modelo
protected function casts(): array { return ['status' => ReleaseStatus::class, ...]; }
```

### 4.3 Borrado lógico 🟢

`index()` filtra `deleted_at IS NULL` y ordena por `created_at`. Con muchas lecciones, un índice `(deleted_at, created_at)` evita el *filesort*.

---

## 5. Velocidad de las propias migraciones

- **`->after()`** (`2026_12_11_000000_add_draft_columns...`): en MySQL anterior a 8.0.29, `ADD COLUMN ... AFTER` obliga a reconstruir la tabla entera. En 8.0.29 o posterior se hace con `ALGORITHM=INSTANT`. Hay que comprobar la versión del servidor de Hostgator con `SELECT VERSION();`. Si es antigua, es mejor añadir las columnas al final.
- **Índices nuevos sobre tablas grandes**: `CREATE INDEX` es *online* en InnoDB, pero en hosting compartido conviene lanzar las migraciones en horas de poco tráfico.
- **Tests**: `php artisan schema:dump --prune` genera `database/schema/mysql-schema.sql`, y así `RefreshDatabase` no ejecuta todas las migraciones en cada test contra MySQL.

---

## 6. Plan de implementación sugerido

Seguir `docs/politica_de_ramas_git.md`: una rama `feature/*` desde `develop`, PR y suite de pruebas en verde.

1. **Migración A (integridad):** puntos 1, 2, 3, 7, 8 y 10, con la consulta previa de duplicados de la sección 2.1.
2. **Código (servicios y controladores):** transacción en `VersionHistoryService`, incremento atómico de QR, `createOrFirst` en intentos, `select()` y paginación en los listados, y `latest()` en `StudioController`.
3. **Tests nuevos:**
   - Dos `snapshot()` seguidos no repiten `version_number`.
   - Un QR con `max_uses = 1` falla en el segundo uso.
   - `respondCheckpoint` repetido no crea un segundo intento.
   - `GET /api/lessons` no devuelve `lesson_draft`.
4. **Migración B (borradores):** separar a `interactive_lesson_drafts` (punto 9), con copia de datos y adaptación de `saveDraft` y `useCloudAutosave.ts`.
5. **Opcionales:** puntos 12, 14, 15 y 16, según cuánto crezcan los datos.
6. Registrar los cambios en `logs/changes.md`, siguiendo la política de inmutabilidad de `docs/`.

---

## 7. Riesgo de seguridad detectado durante la revisión 🔴

`StudioController.php:24-27` (y `:86-87` en el reproductor): si no hay sesión, el controlador busca el usuario `{as}@ilpkg.studio` usando el parámetro `?as=` de la URL. Cualquier visitante puede añadir, por ejemplo, `?as=admin` y operar con los permisos de ese usuario. La rama `main` se despliega automáticamente a producción, así que hay que limitarlo al entorno local:

```php
if (! $currentUser && app()->environment('local')) {
    // resolución de usuario de demostración
}
```

y, en el resto de entornos, exigir autenticación (middleware `auth`).

Relacionado: los nombres de permisos del `README.md` (`releases.publish`, `qr.generate`, …) **no coinciden** con los que usan el seeder y los controladores (`lessons.publish`, `lessons.share.qr`, `lessons.versions.rollback`, …). Hay que actualizar la documentación para que el equipo no configure roles con nombres que no existen.
