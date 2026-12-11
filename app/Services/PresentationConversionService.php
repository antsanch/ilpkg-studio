<?php

namespace App\Services;

use Exception;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use ZipArchive;

class PresentationConversionService
{
    /**
     * Detecta las capacidades disponibles en el servidor actual (local vs hosting compartido).
     */
    public function getCapabilities(): array
    {
        return [
            'libreoffice' => $this->commandExists('soffice'),
            'pdftoppm'    => $this->commandExists('pdftoppm'),
            'imagick'     => extension_loaded('imagick'),
        ];
    }

    /**
     * Convierte una presentación (.pptx, .ppt, .odp, .pdf) a imágenes WebP o extrae sus medios si no hay LibreOffice.
     */
    public function convertPresentationToSlides(string $uploadedFilePath, string $destinationFolder): array
    {
        $extension = strtolower(pathinfo($uploadedFilePath, PATHINFO_EXTENSION));
        $caps = $this->getCapabilities();
        $tempDir = storage_path('app/temp/' . Str::uuid());
        if (!is_dir($tempDir)) {
            mkdir($tempDir, 0755, true);
        }

        try {
            $pdfPath = $uploadedFilePath;

            if ($extension !== 'pdf') {
                if (!$caps['libreoffice']) {
                    if ($extension === 'pptx') {
                        return $this->extractPptxMediaFallback($uploadedFilePath, $destinationFolder);
                    }
                    throw new Exception(
                        'LibreOffice no está disponible en este servidor. Exporta tu presentación a PDF para convertirla al instante en el navegador.'
                    );
                }

                $libreOfficeCmd = sprintf(
                    'soffice --headless --convert-to pdf --outdir %s %s',
                    escapeshellarg($tempDir),
                    escapeshellarg($uploadedFilePath)
                );

                $process = Process::run($libreOfficeCmd);
                if (!$process->successful()) {
                    throw new Exception('Error al convertir la presentación con LibreOffice: ' . $process->errorOutput());
                }

                $filenameWithoutExt = pathinfo($uploadedFilePath, PATHINFO_FILENAME);
                $pdfPath = "{$tempDir}/{$filenameWithoutExt}.pdf";
            }

            if ($caps['pdftoppm']) {
                $slides = $this->rasterizeWithPdftoppm($pdfPath, $tempDir, $destinationFolder);
                return [
                    'mode'   => 'rendered',
                    'slides' => $slides,
                ];
            }

            if ($caps['imagick']) {
                $slides = $this->rasterizeWithImagick($pdfPath, $destinationFolder);
                return [
                    'mode'   => 'rendered',
                    'slides' => $slides,
                ];
            }

            throw new Exception('No hay motor de rasterización (pdftoppm o Imagick) disponible para PDF en el servidor.');
        } finally {
            foreach (glob("{$tempDir}/*") ?: [] as $file) {
                if (is_file($file)) {
                    @unlink($file);
                }
            }
            @rmdir($tempDir);
        }
    }

    private function rasterizeWithPdftoppm(string $pdfPath, string $tempDir, string $destinationFolder): array
    {
        $outputPrefix = "{$tempDir}/slide";
        $cmd = sprintf('pdftoppm -webp -r 150 %s %s', escapeshellarg($pdfPath), escapeshellarg($outputPrefix));
        $process = Process::run($cmd);

        if (!$process->successful()) {
            throw new Exception('Error al rasterizar diapositivas con pdftoppm: ' . $process->errorOutput());
        }

        $generatedFiles = glob("{$tempDir}/slide-*.webp") ?: [];
        natsort($generatedFiles);

        $slides = [];
        $disk = Storage::disk('public');

        foreach (array_values($generatedFiles) as $index => $filePath) {
            $slideNumber = $index + 1;
            $targetRelativePath = "{$destinationFolder}/slide_{$slideNumber}.webp";
            $disk->put($targetRelativePath, file_get_contents($filePath));
            [$width, $height] = getimagesize($filePath) ?: [1920, 1080];

            $slides[] = [
                'id'          => 'slide_' . Str::padLeft((string) $slideNumber, 3, '0'),
                'slideNumber' => $slideNumber,
                'path'        => $targetRelativePath,
                'url'         => $disk->url($targetRelativePath),
                'width'       => $width,
                'height'      => $height,
            ];
        }

        return $slides;
    }

    private function rasterizeWithImagick(string $pdfPath, string $destinationFolder): array
    {
        $imagick = new \Imagick();
        $imagick->setResolution(150, 150);
        $imagick->readImage($pdfPath);

        $slides = [];
        $disk = Storage::disk('public');

        foreach ($imagick as $index => $page) {
            $slideNumber = $index + 1;
            $page->setImageFormat('webp');
            $page->setImageCompressionQuality(88);

            $targetRelativePath = "{$destinationFolder}/slide_{$slideNumber}.webp";
            $disk->put($targetRelativePath, $page->getImageBlob());

            $slides[] = [
                'id'          => 'slide_' . Str::padLeft((string) $slideNumber, 3, '0'),
                'slideNumber' => $slideNumber,
                'path'        => $targetRelativePath,
                'url'         => $disk->url($targetRelativePath),
                'width'       => $page->getImageWidth(),
                'height'      => $page->getImageHeight(),
            ];
        }

        $imagick->clear();
        return $slides;
    }

    private function extractPptxMediaFallback(string $pptxPath, string $destinationFolder): array
    {
        $zip = new ZipArchive();
        if ($zip->open($pptxPath) !== true) {
            throw new Exception('No se pudo abrir el archivo PPTX como contenedor ZIP.');
        }

        $slides = [];
        $disk = Storage::disk('public');
        $counter = 0;

        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            if (!preg_match('/^ppt\/media\/.+\.(png|jpe?g|webp|gif)$/i', $name)) {
                continue;
            }
            $counter++;
            $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
            $content = $zip->getFromIndex($i);
            if ($content === false) {
                continue;
            }

            $targetRelativePath = "{$destinationFolder}/pptx_media_{$counter}.{$ext}";
            $disk->put($targetRelativePath, $content);

            $slides[] = [
                'id'          => 'slide_' . Str::padLeft((string) $counter, 3, '0'),
                'slideNumber' => $counter,
                'path'        => $targetRelativePath,
                'url'         => $disk->url($targetRelativePath),
                'width'       => 1280,
                'height'      => 720,
            ];
        }

        $zip->close();

        return [
            'mode'    => 'media_extracted',
            'warning' => 'LibreOffice no está instalado en producción; se extrajeron las imágenes embebidas del PPTX. Para fidelidad completa de texto y diseño, exporta a PDF.',
            'slides'  => $slides,
        ];
    }

    private function commandExists(string $command): bool
    {
        $disabled = array_map('trim', explode(',', (string) ini_get('disable_functions')));
        if (in_array('proc_open', $disabled, true)) {
            return false;
        }
        $result = Process::run('command -v ' . escapeshellarg($command));
        return $result->successful() && trim($result->output()) !== '';
    }
}
