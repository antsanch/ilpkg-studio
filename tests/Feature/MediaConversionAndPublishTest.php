<?php

namespace Tests\Feature;

use App\Models\InteractiveLesson;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use ZipArchive;

class MediaConversionAndPublishTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_media_capabilities_endpoint_returns_expected_keys(): void
    {
        $response = $this->getJson('/api/media/capabilities');

        $response->assertOk()
            ->assertJsonStructure(['libreoffice', 'pdftoppm', 'imagick']);
    }

    public function test_publish_release_accepts_uploaded_ilpkg_file(): void
    {
        Storage::fake('public');

        $user = User::factory()->create();
        $user->givePermissionTo('lessons.publish');

        $lesson = InteractiveLesson::create([
            'title' => 'Lección Prueba Publish',
            'slug'  => 'leccion-prueba-publish',
        ]);

        $manifest = [
            'formatVersion' => '1.0.0',
            'packageId'     => 'pkg_test_publish',
            'metadata'      => [
                'title'      => 'Lección Prueba Publish',
                'slug'       => 'leccion-prueba-publish',
                'discipline' => 'Anatomía Humana',
                'language'   => 'es-MX',
            ],
            'pedagogy' => [
                'passingScore'             => 80,
                'totalCheckpoints'         => 0,
                'estimatedDurationSeconds' => 60,
            ],
            'assets' => [
                'entrypoint'  => 'lesson.json',
                'thumbnail'   => 'thumb.webp',
                'masterAudio' => ['path' => 'audio/narration.wav'],
                'models3D'    => [
                    ['path' => 'models/anatomy.glb', 'structures' => ['maxilla']],
                ],
            ],
        ];

        $lessonData = [
            'version'  => '1.0.0',
            'timeline' => ['duration' => 60, 'events' => [], 'checkpoints' => []],
        ];

        $tmpZip = tempnam(sys_get_temp_dir(), 'ilpkg');
        $zip = new ZipArchive();
        $zip->open($tmpZip, ZipArchive::OVERWRITE);
        $zip->addFromString('manifest.json', json_encode($manifest));
        $zip->addFromString('lesson.json', json_encode($lessonData));
        $zip->close();

        $uploadedFile = new UploadedFile($tmpZip, 'leccion-prueba-publish.ilpkg', 'application/zip', null, true);

        $response = $this->actingAs($user)->post("/lessons/{$lesson->id}/releases", [
            'version'        => '1.0.1',
            'checksum'       => str_repeat('a', 64),
            'manifest'       => json_encode($manifest),
            'lesson'         => json_encode($lessonData),
            'change_summary' => 'Release con archivo .ilpkg adjunto',
            'package_file'   => $uploadedFile,
        ]);

        $response->assertCreated();
        Storage::disk('public')->assertExists('packages/leccion-prueba-publish_v1.0.1.ilpkg');
    }
}
