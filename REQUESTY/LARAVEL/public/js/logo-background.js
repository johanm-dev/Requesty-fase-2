(function () {
    const logo = document.getElementById("mascota-login");
    if (!logo) return;

    function replaceBlackMatteWithWhite() {
        if (logo.dataset.whiteBackgroundProcessed || !logo.naturalWidth || !logo.naturalHeight) return;

        const canvas = document.createElement("canvas");
        canvas.width = logo.naturalWidth;
        canvas.height = logo.naturalHeight;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return;

        context.drawImage(logo, 0, 0);
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        const pixels = image.data;
        const pixelCount = canvas.width * canvas.height;
        const visited = new Uint8Array(pixelCount);
        const queue = new Int32Array(pixelCount);
        let queueEnd = 0;
        let queueStart = 0;

        function enqueueIfMatte(pixelIndex) {
            if (visited[pixelIndex]) return;
            const offset = pixelIndex * 4;
            if (pixels[offset] > 32 || pixels[offset + 1] > 32 || pixels[offset + 2] > 32) return;
            visited[pixelIndex] = 1;
            queue[queueEnd++] = pixelIndex;
        }

        for (let x = 0; x < canvas.width; x += 1) {
            enqueueIfMatte(x);
            enqueueIfMatte((canvas.height - 1) * canvas.width + x);
        }
        for (let y = 0; y < canvas.height; y += 1) {
            enqueueIfMatte(y * canvas.width);
            enqueueIfMatte(y * canvas.width + canvas.width - 1);
        }

        while (queueStart < queueEnd) {
            const pixelIndex = queue[queueStart++];
            const offset = pixelIndex * 4;
            pixels[offset] = 255;
            pixels[offset + 1] = 255;
            pixels[offset + 2] = 255;

            const x = pixelIndex % canvas.width;
            const y = Math.floor(pixelIndex / canvas.width);
            if (x > 0) enqueueIfMatte(pixelIndex - 1);
            if (x < canvas.width - 1) enqueueIfMatte(pixelIndex + 1);
            if (y > 0) enqueueIfMatte(pixelIndex - canvas.width);
            if (y < canvas.height - 1) enqueueIfMatte(pixelIndex + canvas.width);
        }

        context.putImageData(image, 0, 0);
        logo.dataset.whiteBackgroundProcessed = "true";
        logo.src = canvas.toDataURL("image/png");
    }

    if (logo.complete) {
        replaceBlackMatteWithWhite();
    } else {
        logo.addEventListener("load", replaceBlackMatteWithWhite, { once: true });
    }
})();
