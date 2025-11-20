# Firefox Selfie Test

This Angular project implements a selfie capture feature with proper mobile support and aspect ratio handling for Firefox browsers, particularly on Android devices.

## Issue Description

On Firefox (especially Android 15), when capturing a selfie, the captured image can have incorrect aspect ratio and centering. This happens because:

1. Firefox uses `grabFrame()` from the ImageCapture API
2. `grabFrame()` returns the full camera frame (native camera resolution)
3. The video element uses `object-fit: cover` which crops/centers the video display to fill the container
4. Mobile cameras often have different aspect ratios (16:9, 4:3) than the target display (3:4 portrait = 480x640)
5. Without proper cropping, the captured image doesn't match what's displayed, causing:
   - Face appears off-center
   - Incorrect aspect ratio (head looks round/wide)
   - Part of face cut off

## Implementation Details

### Architecture Overview

The selfie capture system consists of three main components:

```
┌─────────────────────┐
│  SelfieComponent    │  ← Main container, handles UI flow
│  (selfie.component) │
└──────────┬──────────┘
           │
           │ Uses
           │
┌──────────▼──────────┐
│  CameraComponent    │  ← Camera wrapper, handles capture logic
│ (camera.component)  │
└──────────┬──────────┘
           │
           │ Uses
           │
┌──────────▼──────────┐
│  CameraService      │  ← Camera stream management
│ (camera.service)    │
└─────────────────────┘
```

### Component Flow

#### 1. SelfieComponent (`selfie.component.ts`)

**Responsibilities:**
- Manages user interaction (capture button, countdown)
- Handles photo capture flow
- Displays captured photo
- Sends photo to backend service

**Key Features:**

**Countdown Timer (`startCountdown()`)**:
```typescript
- Starts 3-second countdown
- At countdown = 1: Triggers flash effect (flashCamera = true)
- At countdown = 0: Emits takePhoto.next() to trigger capture
- Uses setInterval for countdown updates
```

**Photo Capture (`getPhoto(photo: Blob)`)**:
```typescript
- Receives photo blob from CameraComponent
- Creates object URL for preview display
- Updates UI to show captured photo
- Scrolls to top for better UX
```

**Photo Sending (`sendPhoto()`)**:
```typescript
- Converts Blob to base64 string using FileReader
- Saves base64 to sessionStorage for persistence
- Automatically downloads photo as JPG file
- Sends base64 to SelfieService
- Saves challenges, attempt, maxAttempts to sessionStorage
```

**Retake (`retakePhoto()`)**:
```typescript
- Resets photo state
- Clears countdown timer
- Resets flashCamera flag
- Scrolls to top
```

#### 2. CameraComponent (`camera.component.ts`)

**Responsibilities:**
- Manages camera stream via CameraService
- Handles video display with `object-fit: cover`
- Captures photos with proper aspect ratio handling
- Implements mobile-specific fixes for Firefox

**Key Implementation Details:**

**Camera Initialization (`ngOnInit()`)**:
```typescript
1. Subscribes to camera count (for camera switching UI)
2. Subscribes to camera stream activation
3. Sets video element srcObject to stream
4. Configures MediaRecorder (for video recording support)
5. Configures ImageCapture API (for photo capture)
6. Determines if feed should be flipped (front camera)
7. Starts camera stream via CameraService
```

**Photo Capture Logic (`takePhoto` input setter)**:

The core of the fix is in the `getPhoto()` function which:

1. **Determines Target Dimensions**:
   ```typescript
   const targetWidth = 480;  // Portrait width
   const targetHeight = 640; // Portrait height
   const targetAspect = 0.75; // 480/640 = 3:4 aspect ratio
   ```

2. **Gets Source Photo Dimensions**:
   ```typescript
   - From ImageCapture API: photo.width, photo.height
   - From fallback: video.videoWidth, video.videoHeight
   - Handles both ImageBitmap and Canvas objects
   ```

3. **Calculates Crop (object-fit: cover simulation)**:
   ```typescript
   if (photoAspect > targetAspect) {
     // Photo is wider than target (e.g., 16:9 landscape)
     // Crop left/right: Use full height, calculate narrower width
     sourceHeight = photoHeight;
     sourceWidth = photoHeight * targetAspect; // Maintain 0.75 aspect
     sourceX = (photoWidth - sourceWidth) / 2; // Center horizontally
     sourceY = 0;
   } else {
     // Photo is taller than target (e.g., 9:16 portrait)
     // Crop top/bottom: Use full width, calculate shorter height
     sourceWidth = photoWidth;
     sourceHeight = photoWidth / targetAspect; // Maintain 0.75 aspect
     sourceX = 0;
     sourceY = (photoHeight - sourceHeight) / 2; // Center vertically
   }
   ```

4. **Maintains Exact Aspect Ratio After Rounding**:
   ```typescript
   // Critical: Round one dimension, then recalculate other from aspect ratio
   if (photoAspect > targetAspect) {
     finalSrcHeight = Math.round(photoHeight);
     finalSrcWidth = Math.round(photoHeight * targetAspect); // Recalculate
   } else {
     finalSrcWidth = Math.round(photoWidth);
     finalSrcHeight = Math.round(photoWidth / targetAspect); // Recalculate
   }
   ```

5. **Draws to Canvas**:
   ```typescript
   context.drawImage(
     photo,
     sourceX, sourceY, sourceWidth, sourceHeight,  // Source rectangle
     0, 0, targetWidth, targetHeight                // Destination (480x640)
   );
   ```

6. **Converts to Blob**:
   ```typescript
   canvas.toBlob((blob) => {
     this.photo.emit(blob); // Emits JPEG blob
   }, 'image/jpeg', 1);
   ```

**Photo Capture Methods:**

1. **ImageCapture API (Modern browsers, including Firefox)**:
   ```typescript
   - Uses photoRecorder.grabFrame()
   - Returns ImageBitmap with native camera resolution
   - Requires aspect ratio cropping to match display
   ```

2. **Fallback (Older browsers)**:
   ```typescript
   - Creates canvas from video element
   - Draws video frame to canvas
   - Uses same cropping logic as above
   ```

**Mobile-Specific Fixes:**

1. **Aspect Ratio Calculation**:
   - Compares photo aspect ratio vs target (0.75)
   - Calculates exact crop to maintain target aspect ratio
   - Centers crop horizontally or vertically as needed

2. **Object-Fit Cover Simulation**:
   - Replicates CSS `object-fit: cover` behavior in JavaScript
   - Ensures captured image matches what's displayed
   - Handles different camera aspect ratios correctly

3. **Rounding Precision**:
   - Rounds dimensions while maintaining exact aspect ratio
   - Prevents aspect ratio drift from rounding errors
   - Validates final dimensions before drawing

#### 3. CameraService (`camera.service.ts`)

**Responsibilities:**
- Manages MediaStream lifecycle
- Handles camera device enumeration
- Switches between front/back cameras
- Provides stream observables to components

**Key Features:**

**Stream Management**:
```typescript
- Starts camera stream with getUserMedia()
- Detects facingMode (front/back camera)
- Manages camera device IDs
- Handles device changes (hot-plugging)
- Stops stream and cleans up resources
```

**Camera Switching**:
```typescript
- Enumerates available cameras
- Cycles through cameras when next() called
- Filters out blacklisted/bad devices
- Provides count of available cameras
```

### Template Structure

#### SelfieComponent Template (`selfie.component.html`)

```html
<!-- Camera Preview Section -->
<div class="camera-section" *ngIf="!photo">
  <div class="camera-wrapper">
    <!-- Camera Component: 480x640 portrait -->
    <app-camera 
      [width]="480" 
      [height]="640"
      [takePhoto]="takePhoto"
      (photo)="getPhoto($event)"
      [flashCamera]="flashCamera"
      [showFrame]="true">
    </app-camera>
    
    <!-- Countdown/Button Overlay -->
    <div class="selfie-timer">
      <button (click)="startCountdown()">Capture Photo</button>
      <div class="count">{{countdown}}</div>
    </div>
  </div>
</div>

<!-- Captured Photo Section -->
<div class="photo-section" *ngIf="photo">
  <img #selfie class="selfie-image" />
  <button (click)="sendPhoto()">Send Photo</button>
  <button (click)="retakePhoto()">Retake</button>
</div>
```

#### CameraComponent Template (`camera.component.html`)

```html
<!-- Video element with object-fit: cover -->
<video 
  class="camera" 
  [class.flash]="flashCamera"
  [class.rotate]="flipFeed"
  data-object-fit="cover"
  #video
  [width]="width"
  [height]="height"
  autoplay 
  muted 
  playsinline>
</video>

<!-- Optional UI overlays -->
<div *ngIf="showFrame" class="camera-frame"></div>
<div *ngIf="showCameraChangerShadow" class="change-camera"></div>
```

### Aspect Ratio Handling

**The Core Problem:**

1. **Video Display**: Uses CSS `object-fit: cover`
   - Video stream (e.g., 1280x720, aspect 1.778)
   - Display container (480x640, aspect 0.75)
   - CSS automatically crops and centers to fill container

2. **Photo Capture**: Gets full video frame
   - ImageCapture.grabFrame() returns full frame (1280x720)
   - No automatic cropping
   - Must manually crop to match display

3. **Solution**: Calculate crop that matches `object-fit: cover`:
   ```typescript
   // Example: Photo 1280x720 (1.778), Target 480x640 (0.75)
   // Photo is wider → crop left/right
   sourceHeight = 720;                    // Use full height
   sourceWidth = 720 * 0.75 = 540;       // Calculate width for 0.75 aspect
   sourceX = (1280 - 540) / 2 = 370;     // Center horizontally
   sourceY = 0;                           // Use top
   ```

### Mobile-Specific Considerations

**Android Firefox Issues:**

1. **Camera Aspect Ratios**:
   - Front camera: Often 4:3 or 16:9
   - Back camera: Often 16:9
   - Target: 3:4 portrait (480x640)

2. **Display Constraints**:
   - Container: 480x640px fixed
   - Video uses `object-fit: cover` to fill
   - Must match this exact crop in capture

3. **Transform Handling**:
   - Video uses `transform: scaleX(-1)` to mirror front camera
   - Transform doesn't affect capture dimensions
   - Only affects visual display

**Fixes Applied:**

1. ✅ Aspect ratio calculation matches `object-fit: cover`
2. ✅ Centers crop horizontally or vertically
3. ✅ Maintains exact aspect ratio after rounding
4. ✅ Handles both ImageCapture API and fallback methods
5. ✅ Mobile-responsive camera wrapper styling
6. ✅ Validates dimensions before drawing

### Data Flow

```
User clicks "Capture Photo"
    ↓
SelfieComponent.startCountdown()
    ↓
3-second countdown
    ↓
At countdown 0: takePhoto.next() emitted
    ↓
CameraComponent.takePhoto subscription triggered
    ↓
if (ImageCapture API available):
    photoRecorder.grabFrame() → ImageBitmap
else:
    Draw video to Canvas → Canvas
    ↓
getPhoto(photo) function:
    1. Get photo dimensions
    2. Calculate crop (match object-fit: cover)
    3. Draw cropped region to 480x640 canvas
    4. Convert to JPEG Blob
    ↓
photo.emit(blob)
    ↓
SelfieComponent.getPhoto(blob):
    1. Create object URL for preview
    2. Display photo
    3. Enable send/retake buttons
    ↓
User clicks "Send Photo"
    ↓
SelfieComponent.sendPhoto():
    1. FileReader converts Blob → base64
    2. Save to sessionStorage
    3. Auto-download JPG file
    4. SelfieService.sendSelfie(base64)
    ↓
Backend API call
    ↓
Response: challenges, attempt, maxAttempts
```

### CSS Styling

**Camera Wrapper** (`selfie.component.scss`):
```scss
.camera-wrapper {
  width: 480px;
  height: 640px;          // Portrait aspect ratio
  position: relative;
  overflow: hidden;       // Hide video overflow from object-fit
  
  // Mobile responsive
  @media (max-width: 600px) {
    width: 100%;
    aspect-ratio: 480 / 640; // Maintain portrait ratio
  }
}
```

**Video Element** (`camera.component.scss`):
```scss
.camera {
  width: 100%;
  height: 100%;
  object-fit: cover;      // CRITICAL: Crops/centers to fill container
  object-position: center;
  transform: scaleX(-1);  // Mirror for front camera (selfie mode)
}
```

### Debugging & Logging

The implementation includes comprehensive logging:

```typescript
console.log('Photo capture:', {
  photoDimensions: "1280x720",
  photoAspect: "1.778",
  targetDimensions: "480x640",
  targetAspect: "0.750",
  crop: {
    x: 370,
    y: 0,
    width: 540,
    height: 720,
    aspectRatio: "0.750"  // Should match targetAspect
  },
  calculation: "cropping left/right"
});
```

**What to Check in Console:**
- `crop.aspectRatio` should be `0.750` (not `1.000` or other)
- `crop.width` < `crop.height` for portrait
- `aspectDiff` should be `< 0.01` (close to 0)
- `calculation` shows which direction is being cropped

## Setup

1. Install dependencies:
```bash
npm install
```

2. Run the development server:
```bash
npm start
```

3. Open the app in Firefox browser (or Chrome for testing)

4. Grant camera permissions when prompted

5. Click "Capture Photo" to take a selfie

6. The captured image will be automatically downloaded so you can inspect it

## Testing

### Desktop Testing
- Open in Firefox or Chrome
- Grant camera permissions
- Capture photo
- Compare downloaded image with preview
- Check console logs for crop calculations

### Mobile Testing (Android 15 Firefox)

**Issues to Watch For:**
- ✅ Face should be centered in captured photo
- ✅ Head should not look round/wide (correct aspect ratio)
- ✅ Photo should match preview (no cropping issues)
- ✅ Crop aspect ratio in logs should be `0.750`

**Console Logs to Verify:**
```javascript
Photo capture: {
  crop: {
    aspectRatio: "0.750"  // ← Must match target aspect
  },
  aspectDiff: "0.00000"   // ← Should be close to 0
}
```

### Common Issues & Solutions

**Issue: Head looks round/wide**
- **Cause**: Crop aspect ratio not matching target (0.75)
- **Check**: Console log `crop.aspectRatio`
- **Fix**: Verify rounding maintains aspect ratio

**Issue: Face off-center**
- **Cause**: Crop calculation not centering correctly
- **Check**: Console log `crop.x` and `crop.y`
- **Fix**: Ensure sourceX and sourceY center the crop

**Issue: Part of face cut off**
- **Cause**: Crop too small or positioned incorrectly
- **Check**: Console log crop dimensions vs photo dimensions
- **Fix**: Verify crop fits within photo bounds

## Files

### Core Components

- **`src/app/selfie/selfie.component.ts`** - Main selfie component
  - Manages countdown timer
  - Handles photo capture flow
  - Sends photo to backend

- **`src/app/selfie/selfie.component.html`** - Selfie component template
  - Camera preview section
  - Captured photo display
  - Action buttons (capture, send, retake)

- **`src/app/selfie/selfie.component.scss`** - Selfie component styles
  - Camera wrapper (480x640 portrait)
  - Mobile responsive styling
  - Button and overlay styles

- **`src/app/selfie/selfie.service.ts`** - Mock backend service
  - Simulates API call to backend
  - Returns mock challenges response

### Camera Components

- **`src/app/shared/camera/camera.component.ts`** - Camera component
  - Manages video stream
  - Handles photo capture with aspect ratio fixes
  - Implements object-fit: cover simulation

- **`src/app/shared/camera/camera.component.html`** - Camera template
  - Video element with object-fit: cover
  - Optional frame overlay
  - Camera switch button

- **`src/app/shared/camera/camera.component.scss`** - Camera styles
  - Video element styling
  - object-fit: cover configuration
  - Transform for mirroring

- **`src/app/shared/camera/camera.service.ts`** - Camera service
  - MediaStream management
  - Camera enumeration
  - Stream activation handling

## Technical Details

### Photo Capture Flow

1. **Trigger**: User completes countdown → `takePhoto.next()` emitted

2. **Capture Method Selection**:
   - **ImageCapture API** (Firefox, Chrome):
     ```typescript
     photoRecorder.grabFrame() → ImageBitmap
     ```
   - **Fallback** (Safari, older browsers):
     ```typescript
     Draw video element to Canvas → Canvas
     ```

3. **Aspect Ratio Correction**:
   ```typescript
   // Calculate crop to match object-fit: cover
   if (photoAspect > targetAspect) {
     // Crop left/right (center horizontally)
     sourceWidth = photoHeight * targetAspect;
     sourceX = (photoWidth - sourceWidth) / 2;
   } else {
     // Crop top/bottom (center vertically)
     sourceHeight = photoWidth / targetAspect;
     sourceY = (photoHeight - sourceHeight) / 2;
   }
   ```

4. **Canvas Drawing**:
   ```typescript
   // Draw cropped region to target canvas (480x640)
   context.drawImage(
     photo,
     sourceX, sourceY, sourceWidth, sourceHeight,  // Source
     0, 0, 480, 640                                 // Destination
   );
   ```

5. **Blob Conversion**:
   ```typescript
   canvas.toBlob(blob => emit(blob), 'image/jpeg', 1);
   ```

### Aspect Ratio Math

**Target**: 480x640 = 0.75 aspect ratio (portrait)

**Example Scenarios**:

**Scenario 1**: Photo is 1280x720 (landscape, 16:9)
- Photo aspect: 1.778
- Target aspect: 0.75
- Photo is wider → crop left/right
- Crop: 540x720 (0.75 aspect)
- SourceX: 370 (centered)

**Scenario 2**: Photo is 720x1280 (portrait, 9:16)
- Photo aspect: 0.5625
- Target aspect: 0.75
- Photo is taller → crop top/bottom
- Crop: 720x960 (0.75 aspect)
- SourceY: 160 (centered)

### Browser Compatibility

**ImageCapture API Support**:
- ✅ Firefox 90+ (desktop and mobile)
- ✅ Chrome 59+
- ❌ Safari (uses fallback method)

**Fallback Method**:
- ✅ Works in all browsers
- Draws video element to canvas
- Uses same cropping logic

## Mobile Testing Checklist

When testing on Android 15 Firefox, verify:

- [ ] Face is centered in captured photo
- [ ] Aspect ratio is correct (portrait, not square/wide)
- [ ] Photo matches video preview
- [ ] Console shows `crop.aspectRatio: "0.750"`
- [ ] Console shows `aspectDiff: "0.00000"` (or very small)
- [ ] No distortion (head doesn't look round/wide)
- [ ] Full face visible in captured image

