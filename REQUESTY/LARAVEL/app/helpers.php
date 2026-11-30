<?php

if (!function_exists('asset_bundle')) {
    /**
     * Resolve a hashed flat asset bundle from public/build/manifest.json.
     */
    function asset_bundle(string $entry): string
    {
        static $manifest = null;

        if ($manifest === null) {
            $path = base_path('bootstrap/cache/asset-manifest.json');
            if (is_file($path)) {
                $decoded = json_decode((string) file_get_contents($path), true);
                $manifest = is_array($decoded) ? $decoded : [];
            } else {
                $manifest = [];
            }
        }

        $target = $manifest[$entry] ?? ('build/' . ltrim($entry, '/'));

        return asset(ltrim((string) $target, '/'));
    }
}
