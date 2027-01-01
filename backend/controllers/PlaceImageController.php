<?php

declare(strict_types=1);

final class PlaceImageController
{
    private const MAX_FILE_SIZE = 5242880;

    private const MIME_EXTENSIONS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    public function __construct(private string $rootDirectory)
    {
    }

    public function upload(array $file): never
    {
        $uploadError = $file['error'] ?? UPLOAD_ERR_NO_FILE;
        if ($uploadError !== UPLOAD_ERR_OK) {
            $message = in_array($uploadError, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)
                ? 'Image must be 5 MB or smaller.'
                : 'Choose an image file to upload.';
            Response::error(400, $message, [
                ['field' => 'image', 'message' => $message],
            ]);
        }

        $temporaryPath = $file['tmp_name'] ?? null;
        if (!is_string($temporaryPath) || !is_uploaded_file($temporaryPath)) {
            Response::error(400, 'The uploaded image could not be verified.', [
                ['field' => 'image', 'message' => 'Choose a valid image file.'],
            ]);
        }

        $fileSize = filesize($temporaryPath);
        if (!is_int($fileSize) || $fileSize < 1 || $fileSize > self::MAX_FILE_SIZE) {
            Response::error(400, 'Image must be between 1 byte and 5 MB.', [
                ['field' => 'image', 'message' => 'Image must be between 1 byte and 5 MB.'],
            ]);
        }

        $mimeType = (new finfo(FILEINFO_MIME_TYPE))->file($temporaryPath);
        if (!is_string($mimeType) || !isset(self::MIME_EXTENSIONS[$mimeType])) {
            Response::error(400, 'Choose a JPG, PNG, WEBP, or GIF image.', [
                ['field' => 'image', 'message' => 'Unsupported image type.'],
            ]);
        }

        $scriptDirectory = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? ''));
        $publicDirectorySuffix = '/backend/public';
        if (!str_ends_with($scriptDirectory, $publicDirectorySuffix)) {
            throw new RuntimeException('Unable to determine the public place image URL path.');
        }
        $projectPath = substr($scriptDirectory, 0, -strlen($publicDirectorySuffix));

        $uploadDirectory = $this->rootDirectory
            . DIRECTORY_SEPARATOR . 'backend'
            . DIRECTORY_SEPARATOR . 'public'
            . DIRECTORY_SEPARATOR . 'uploads'
            . DIRECTORY_SEPARATOR . 'places';
        if (!is_dir($uploadDirectory)
            && !mkdir($uploadDirectory, 0755, true)
            && !is_dir($uploadDirectory)) {
            throw new RuntimeException('Unable to create the place image upload directory.');
        }

        $fileName = bin2hex(random_bytes(16)) . '.' . self::MIME_EXTENSIONS[$mimeType];
        $destination = $uploadDirectory . DIRECTORY_SEPARATOR . $fileName;
        if (!move_uploaded_file($temporaryPath, $destination)) {
            throw new RuntimeException('Unable to store the uploaded place image.');
        }

        $imageUrl = $projectPath . '/backend/public/uploads/places/' . $fileName;

        Response::success('Place image uploaded.', ['image_url' => $imageUrl], 201);
    }
}
