<?php

namespace Tests\Feature;

use App\Models\InteractiveLesson;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CloudDraftAutosaveTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_authorized_user_can_autosave_json_and_package_draft(): void
    {
        Storage::fake('public');

        $user = User::factory()->create();
        $user->givePermissionTo('lessons.edit.timeline');

        $lesson = InteractiveLesson::create([
            'title' => 'Proyecto Borrador',
            'slug'  => 'proyecto-borrador',
        ]);

        $manifest = ['formatVersion' => '1.0.0', 'metadata' => ['title' => 'Actualizado']];
        $lessonData = ['version' => '1.0.0', 'timeline' => ['duration' => 60, 'events' => [], 'checkpoints' => []]];
        $dummyPkg = UploadedFile::fake()->create('draft.ilpkg', 64, 'application/zip');

        $response = $this->actingAs($user)->post("/api/lessons/{$lesson->id}/draft", [
            'title'        => 'Proyecto Borrador Editado',
            'manifest'     => json_encode($manifest),
            'lesson'       => json_encode($lessonData),
            'package_file' => $dummyPkg,
        ]);

        $response->assertOk()
            ->assertJsonPath('id', $lesson->id)
            ->assertJsonPath('draft_package_path', "drafts/{$lesson->id}.ilpkg");

        Storage::disk('public')->assertExists("drafts/{$lesson->id}.ilpkg");
        $this->assertDatabaseHas('interactive_lessons', [
            'id'                 => $lesson->id,
            'title'              => 'Proyecto Borrador Editado',
            'draft_package_path' => "drafts/{$lesson->id}.ilpkg",
        ]);
    }
}
