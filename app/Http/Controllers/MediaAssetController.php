<?php

namespace App\Http\Controllers;

use App\Services\PresentationConversionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class MediaAssetController extends Controller
{
    public function capabilities(PresentationConversionService $service): JsonResponse
    {
        return response()->json($service->getCapabilities());
    }

    public function convertPresentation(
        Request $request,
        PresentationConversionService $service
    ): JsonResponse {
        $canEdit = $request->user()?->can('lessons.edit.timeline')
            || $request->user()?->can('lessons.create');

        abort_unless($canEdit, 403, 'No autorizado para procesar presentaciones.');

        $request->validate([
            'presentation' => ['required', 'file', 'mimes:pdf,pptx,ppt,odp', 'max:102400'],
        ]);

        $file = $request->file('presentation');
        $tempFile = $file->storeAs('temp_uploads', Str::uuid() . '.' . $file->getClientOriginalExtension());
        $absolutePath = storage_path('app/private/' . $tempFile);

        if (!file_exists($absolutePath)) {
            $absolutePath = storage_path('app/' . $tempFile);
        }

        try {
            $folder = 'slides/' . Str::uuid();
            $result = $service->convertPresentationToSlides($absolutePath, $folder);
            return response()->json($result);
        } finally {
            if (file_exists($absolutePath)) {
                @unlink($absolutePath);
            }
        }
    }
}
