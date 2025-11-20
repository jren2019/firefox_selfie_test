# Firefox Selfie Test

This Angular project reproduces the Firefox selfie centering issue.

## Issue Description

In Firefox, when capturing a selfie using the camera component, the captured image is not centered correctly. This happens because:

1. Firefox uses `grabFrame()` from the ImageCapture API
2. `grabFrame()` returns the full camera frame
3. The video element uses `object-fit: cover` which crops/centers the video display
4. The original code doesn't account for this mismatch, causing the captured photo to be off-center

## Setup

1. Install dependencies:
```bash
npm install
```

2. Run the development server:
```bash
npm start
```

3. Open the app in Firefox browser

4. Grant camera permissions when prompted

5. Click "Capture Photo" to take a selfie

6. The captured image will be automatically downloaded so you can inspect it

## Testing

- The app will automatically download the captured selfie image
- Check the browser console for debug information
- Compare the downloaded image with what you see in the video preview
- In Firefox, you should notice the face is not centered in the captured image

## Files

- `src/app/shared/camera/camera.component.ts` - Camera component (WITHOUT the fix - original version)
- `src/app/selfie/selfie.component.ts` - Selfie component that uses the camera
- `src/app/selfie/selfie.service.ts` - Mock service that simulates sending the selfie

