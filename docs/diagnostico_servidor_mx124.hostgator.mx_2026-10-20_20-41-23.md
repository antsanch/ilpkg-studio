# Informe de Diagnóstico y Capacidades de Optimización Web
**Servidor:** `mx124.hostgator.mx`  
**Fecha de generación:** 2026-10-20 20:41:23 CST  
**Usuario de ejecución:** `drtechso` (Permisos root: No (modo sin privilegios))  

---


## 1. Sistema Operativo y Virtualización

- **Sistema Operativo:** Desconocido
- **Arquitectura:** x86_64
- **Versión del Kernel:** 5.14.0-687.15.1.el9_8.x86_64
- **Tiempo de Actividad (Uptime):** up 18 weeks, 3 days, 2 hours, 34 minutes
- **Tipo de Virtualización / Contenedor:** kvm
- **Carga promedio (Load Average):** `0.42 0.46 0.47 8/3686 89   `


## 2. Hardware y Rendimiento Base

### CPU
- **Modelo:** AMD EPYC 9J45 128-Core Processor
- **Núcleos / Hilos:** 24 vCPUs / Núcleos
- **Frecuencia actual:** 2695.950 MHz
- **Aceleración Hardware (AES-NI):** ✅ Soportado (Ideal para SSL/TLS rápido)

### Memoria RAM y Swap
```
               total        used        free      shared  buff/cache   available
Mem:            87Gi        47Gi       1.9Gi        18Gi        58Gi        40Gi
Swap:             0B          0B          0B
```

### Almacenamiento y Espacio en Disco
```
Filesystem      Size  Used Avail Use% Mounted on
/dev/sdb1        74G   22G   49G  31% /opt
/dev/sdb2        15G   40M   14G   1% /tmp
/dev/sdb3       322G  162G  148G  53% /var
/dev/sda        410G  209G  193G  53% /var/lib/mysql
/dev/sdd        1.5T  1.5T   57G  97% /home1/drtechso
```

### Uso de Inodos (Límite de número de archivos pequeños en CMS/Cache)
```
Filesystem        Inodes    IUsed    IFree IUse% Mounted on
/dev/sdb1        4915200   438943  4476257    9% /opt
/dev/sdb2         983040      376   982664    1% /tmp
/dev/sdb3       21430272   651133 20779139    4% /var
/dev/sda        27328512   158052 27170460    1% /var/lib/mysql
/dev/sdd       100728832 15890728 84838104   16% /home1/drtechso
```

### Tipo de Discos Detectados
No se pudo leer información directa de /sys/block.

### Prueba I/O Rápida en /tmp (256 MB)
- **Escritura:** `./server_web_audit.sh: line 167: /bin/dd: Permission denied`
- **Lectura:** `./server_web_audit.sh: line 168: /bin/dd: Permission denied`


## 3. Parámetros de Kernel y Límites de Red

| Parámetro | Valor Actual | Recomendación para Alto Tráfico Web |
| :--- | :--- | :--- |
| **vm.swappiness** | `10` | 10 a 30 (evita swap excesivo con suficiente RAM) |
| **net.core.somaxconn** | `511` | >= 4096 (cola de conexiones pendientes en servidores web) |
| **tcp_congestion_control** | `cubic` | `bbr` (reduce latencia y mejora throughput HTTP/2-3) |
| **tcp_max_syn_backlog** | `4096` | >= 4096 (mitiga ráfagas de tráfico y picos SYN) |
| **fs.file-max** | `9223372036854775807` | Suficiente para todos los descriptores del sistema |
| **ulimit -n (open files)** | `100` | >= 65535 para Nginx/Apache/MySQL |


## 4. Servidores Web y Proxies

### Apache / HTTPD Detectado
- **Versión:** `Server version: Apache/2.4.69 (cPanel)
Server built:   Oct  2 2026 00:00:00`
- **MPM Activo:** **** ✅ (Modo moderno)
- **Estado del servicio:** Desconocido


## 5. Lenguajes y Motores de Ejecución

### PHP (CLI / Global)
- **Versión:** `PHP 8.4.26 (cli) (built: Sep 30 2026 00:00:00) (NTS)`
- **OPcache Habilitado:** ✅ Sí
- **Extensiones de Caché/Aceleración:**
  - Redis extension: ✅ Instalada
  - Memcached extension: ❌ No presente
  - APCu extension: ✅ Instalada
  - ImageMagick (Imagick): ✅ Instalada
- **Parámetros Básicos (CLI):**
  - `memory_limit`: `512M`
  - `max_execution_time`: `0`
  - `upload_max_filesize`: `512M`
- **Procesos PHP-FPM / lsphp activos:** `0 procesos`

### Python
- **Versión:** `Python 3.9.25`


## 6. Bases de Datos y Motores de Caché

### MySQL / MariaDB
- **Estado del Proceso:** `No activo`
- **Versión binario:** `mysql  Ver 14.14 Distrib 5.7.44-48, for Linux (x86_64) using  8.1`

### PostgreSQL
- **Estado del Proceso:** `No activo`

### Redis (Caché en Memoria)
- **Estado del Proceso:** `No activo` ⚠️ Inactivo o no instalado

### Memcached
- **Estado del Proceso:** `No activo`

### Varnish Cache
- **Estado del Proceso:** `No activo`

## 7. Puertos en Escucha y Tráfico de Red

### Puertos TCP en Escucha (Servicios Web y Bases de Datos)
```
tcp   LISTEN 0      511    10.53.186.110:443        0.0.0.0:*          
tcp   LISTEN 0      511    10.53.186.110:80         0.0.0.0:*          
tcp   LISTEN 0      511    10.53.178.192:80         0.0.0.0:*          
tcp   LISTEN 0      511    10.53.178.192:443        0.0.0.0:*          
tcp   LISTEN 0      511    10.53.176.219:80         0.0.0.0:*          
tcp   LISTEN 0      511    10.53.176.219:443        0.0.0.0:*          
tcp   LISTEN 0      511    10.53.188.163:443        0.0.0.0:*          
tcp   LISTEN 0      511    10.53.188.163:80         0.0.0.0:*          
tcp   LISTEN 0      511    10.53.188.199:443        0.0.0.0:*          
tcp   LISTEN 0      511    10.53.188.199:80         0.0.0.0:*          
tcp   LISTEN 0      511        127.0.0.1:8443       0.0.0.0:*          
tcp   LISTEN 0      128          0.0.0.0:22         0.0.0.0:*          
tcp   LISTEN 0      128          0.0.0.0:2222       0.0.0.0:*          
tcp   LISTEN 0      511        127.0.0.1:80         0.0.0.0:*          
tcp   LISTEN 0      511        127.0.0.1:443        0.0.0.0:*          
tcp   LISTEN 0      511        127.0.0.1:8080       0.0.0.0:*          
tcp   LISTEN 0      128             [::]:22            [::]:*          
tcp   LISTEN 0      128             [::]:2222          [::]:*          
tcp   LISTEN 0      80                 *:3306             *:*          
```

### Resumen de Estados de Conexión TCP
```
Total: 3381
TCP:   3194 (estab 424, closed 2419, orphaned 17, timewait 2401)

Transport Total     IP        IPv6
RAW	  2         1         1        
UDP	  166       163       3        
TCP	  775       756       19       
INET	  943       920       23       
FRAG	  0         0         0        
```


## 8. Top Procesos (Consumo de CPU y Memoria)

### Top 10 Procesos por Consumo de Memoria
```
USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND
drtechso       1  0.0  0.0   8648  5572 ?        SN   20:40   0:00 /usr/local/cpanel/bin/jailshell -l
drtechso      72  1.0  0.0   7468  4244 ?        SN+  20:41   0:00 bash ./server_web_audit.sh
drtechso     248  0.0  0.0  10052  3740 ?        RN+  20:41   0:00 ps aux --sort=-%mem
drtechso     244  0.0  0.0   7464  3504 ?        SN+  20:41   0:00 bash ./server_web_audit.sh
drtechso     245  0.0  0.0   7468  3508 ?        SN+  20:41   0:00 bash ./server_web_audit.sh
drtechso     246  0.0  0.0   7468  3508 ?        SN+  20:41   0:00 bash ./server_web_audit.sh
drtechso     247  0.0  0.0   5744  2200 ?        SN+  20:41   0:00 cat
drtechso     249  0.0  0.0   5612  2208 ?        SN+  20:41   0:00 head -n 11
```

### Top 10 Procesos por Consumo de CPU
```
USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND
drtechso      72  1.0  0.0   7468  4244 ?        SN+  20:41   0:00 bash ./server_web_audit.sh
drtechso       1  0.0  0.0   8648  5572 ?        SN   20:40   0:00 /usr/local/cpanel/bin/jailshell -l
drtechso     251  0.0  0.0   7464  3504 ?        SN+  20:41   0:00 bash ./server_web_audit.sh
drtechso     252  0.0  0.0   7468  3508 ?        SN+  20:41   0:00 bash ./server_web_audit.sh
drtechso     253  0.0  0.0   7468  3508 ?        SN+  20:41   0:00 bash ./server_web_audit.sh
drtechso     254  0.0  0.0   5744  2200 ?        SN+  20:41   0:00 cat
drtechso     255  0.0  0.0  10052  3752 ?        RN+  20:41   0:00 ps aux --sort=-%cpu
drtechso     256  0.0  0.0   5612  2208 ?        SN+  20:41   0:00 head -n 11
```


## 9. Entorno de Hosting y Directorios Web

- **Panel de Control Detectado:** **cPanel / WHM**
- **Docker Instalado:** ❌ No

### Detección de Rutas Web Habituales
- Ruta encontrada: `/var/www`
- Ruta encontrada: `/var/www/html`

---

## 10. Checklist Rápido de Optimización para Análisis

- [ ] **Aceleración TLS:** ¿Soporta AES-NI y HTTP/2 o HTTP/3?
- [ ] **Caché de Objetos:** ¿Redis está instalado y activo para evitar consultas recurrentes a MySQL?
- [ ] **PHP OPcache:** ¿Está habilitado y con suficiente memoria reservada?
- [ ] **Servidor Web:** ¿Apache está en modo 'event' o se está utilizando Nginx / LiteSpeed?
- [ ] **Buffer Pool MySQL:** ¿Configurado según la cantidad de RAM disponible?
- [ ] **Límites de Conexiones:** ¿`somaxconn` y `ulimit -n` ajustados para evitar cuellos de botella en picos?

---
*Reporte generado automáticamente por `server_web_audit.sh`.*
