<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('interactive_lessons', function (Blueprint $table) {
            $table->json('manifest_draft')->nullable()->after('current_release_id');
            $table->json('lesson_draft')->nullable()->after('manifest_draft');
            $table->string('draft_package_path')->nullable()->after('lesson_draft');
            $table->timestamp('draft_saved_at')->nullable()->after('draft_package_path');
        });
    }

    public function down(): void
    {
        Schema::table('interactive_lessons', function (Blueprint $table) {
            $table->dropColumn([
                'manifest_draft',
                'lesson_draft',
                'draft_package_path',
                'draft_saved_at',
            ]);
        });
    }
};
