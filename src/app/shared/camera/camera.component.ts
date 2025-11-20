import { Component, OnInit, AfterViewInit, Input, ViewChild, Output, EventEmitter, OnDestroy } from '@angular/core';
import { Observable, Subscription, interval } from 'rxjs';
import 'objectFitPolyfill/dist/objectFitPolyfill.min';

import { CameraService } from './camera.service';

declare var MediaRecorder: any;
declare var ImageCapture: any;

@Component({
  selector: 'app-camera',
  templateUrl: './camera.component.html',
  styleUrls: ['./camera.component.scss']
})
export class CameraComponent implements OnInit, AfterViewInit, OnDestroy {

  @Input() width;
  @Input() height;
  @Input() flashCamera: boolean = false;
  @Input() showFrame: boolean = false;
  @Input() showCameraChanger: boolean = false;

  @Output() photo: EventEmitter<any> = new EventEmitter<any>();
  @Output() video: EventEmitter<any> = new EventEmitter<any>();
  @Output() readyToRecord: EventEmitter<boolean> = new EventEmitter<boolean>();
  @Output() error: EventEmitter<any> = new EventEmitter<any>();

  @ViewChild('video', { static: true }) videoFeed: any;

  cameraCountSubscription: Subscription;
  activateStreamSubscription: Subscription;
  videoRecorder: any;
  videoSubscription: Subscription;
  photoRecorder: any;
  photoSubscription: Subscription;
  showCameraChangerShadow: boolean = false;
  flipFeed: boolean = true;
  options = { mimeType: 'video/webm;codecs=vp9' };
  //private readonly isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
  private readonly isSafari = /Safari\/[\d.]+/.test(navigator.userAgent) &&
                            !/Chrome\/[\d.]+/.test(navigator.userAgent) &&
                            !/Chromium\/[\d.]+/.test(navigator.userAgent) &&
                            !/Edg\/[\d.]+/.test(navigator.userAgent);
  constructor(
    private camera: CameraService,
  ) { }

  onChangeCamera() {
    this.camera.next();
  }

  ngOnInit() {
    this.cameraCountSubscription = this.camera.count.subscribe({
      next: (count) => {
        this.showCameraChangerShadow = this.showCameraChanger && count > 1;
      }
    });

    this.activateStreamSubscription = this.camera.activateStream.subscribe((res) => {
        if (!res) {
          return;
        }

        if (res instanceof Error) {
          if (res.name === 'NotAllowedError') {
            console.error('Camera permission denied');
            this.error.emit('Camera permission denied');
          } else {
            console.error('Camera error:', res);
            this.error.emit(res);
          }

          return;
        }

        const stream = res as MediaStream;
        const _video = this.videoFeed.nativeElement;
        if (_video.srcObject !== undefined) {
          _video.srcObject = stream;
          _video.style.backgroundColor = "#00000";
        } else {
          _video.src = URL.createObjectURL(stream as any);
          _video.style.backgroundColor = "#00000";
        }
        _video.onloadedmetadata = () => {
          _video.play();
        };

      if ((<any>window).MediaRecorder) {
        if (!this.isSafari) {
          this.options = {mimeType: 'video/webm;codecs=vp9'};
          if (!MediaRecorder.isTypeSupported(this.options.mimeType)) {
            console.error('${vm.options.mimeType} is not Supported');
            this.options = {mimeType: 'video/webm;codecs=vp8'};
            if (!MediaRecorder.isTypeSupported(this.options.mimeType)) {
              console.error('${vm.options.mimeType} is not Supported');
              this.options = {mimeType: 'video/webm'};
              if (!MediaRecorder.isTypeSupported(this.options.mimeType)) {
                console.error('${vm.options.mimeType} is not Supported');
                this.options = {mimeType: ''};
              }
            }
          }
        }

        try {
          this.videoRecorder = new MediaRecorder(stream, this.options);
        } catch (e) {
          console.log(e);
        }

      } else {
        this.videoRecorder = false;
      }

        if ((<any>window).ImageCapture) {
          this.photoRecorder = new ImageCapture(stream.getVideoTracks()[0]);
        } else {
          this.photoRecorder = false;
        }

        if (!this.videoRecorder) {
          setTimeout(() => {
            this.readyToRecord.emit(true);
          }, 500);
        } else {
          this.readyToRecord.emit(true);
        }

        this.flipFeed = stream.getVideoTracks().map((track) => {
          // Firefox is crap and doesn't even have this in the settings,
          // so we just default to flipping it like it always has.
          const facingMode = track.getSettings().facingMode;
          return !facingMode || facingMode === 'user'
        })[0];

        this.camera.readyToChange();
    });
    this.camera.start();
  }

  ngOnDestroy() {
    this.camera.stop();
    // close all subscriptions
    if (this.photoSubscription)
      this.photoSubscription.unsubscribe();
    if (this.videoSubscription)
      this.videoSubscription.unsubscribe();
    if (this.activateStreamSubscription)
      this.activateStreamSubscription.unsubscribe();
    if (this.cameraCountSubscription)
      this.cameraCountSubscription.unsubscribe();
  }

  ngAfterViewInit() {
    // Run the object-fit polyfill for Edge etc.
    // For some reason this was getting wrong calculations when run straight away,
    // so I just delayed it's running a bit
    setTimeout(() => {
      (<any>window).objectFitPolyfill();
    }, 200);

    // toBlob polyfill. Put this here since the above was here.
    if (!HTMLCanvasElement.prototype.toBlob) {
      Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
        value: function (callback, type, quality) {
          const canvas = this;
          setTimeout(function () {

            const binStr = atob(canvas.toDataURL(type, quality).split(',')[1]),
              len = binStr.length,
              arr = new Uint8Array(len);

            for (let i = 0; i < len; i++) {
              arr[i] = binStr.charCodeAt(i);
            }

            callback(new Blob([arr], { type: type || 'image/png' }));
          });
        }
      });
    }
  }

  @Input() set takePhoto(takePhoto: Observable<void>) {
    if (this.photoSubscription) {
      this.photoSubscription.unsubscribe();
    }

    this.photoSubscription = takePhoto.subscribe(() => {
      const getPhoto = (photo) => {
        // Ensure width and height are numbers
        const targetWidth = Number(this.width) || 480;
        const targetHeight = Number(this.height) || 640;
        
        // Get target aspect ratio (what we want to capture: 480x640 = 0.75 portrait)
        const targetAspect = targetWidth / targetHeight;
        
        // Get source photo dimensions - handle both ImageBitmap and Canvas
        let photoWidth: number, photoHeight: number;
        if (photo instanceof HTMLCanvasElement || photo instanceof HTMLImageElement || photo instanceof HTMLVideoElement) {
          photoWidth = photo.width || (photo as HTMLVideoElement).videoWidth || (photo as HTMLImageElement).naturalWidth;
          photoHeight = photo.height || (photo as HTMLVideoElement).videoHeight || (photo as HTMLImageElement).naturalHeight;
        } else {
          // ImageBitmap or similar
          photoWidth = photo.width || (photo as any).videoWidth || (photo as any).naturalWidth;
          photoHeight = photo.height || (photo as any).videoHeight || (photo as any).naturalHeight;
        }
        
        // Ensure we have valid dimensions
        if (!photoWidth || !photoHeight || photoWidth === 0 || photoHeight === 0) {
          console.error('Invalid photo dimensions:', photoWidth, photoHeight);
          return;
        }
        
        const photoAspect = photoWidth / photoHeight;
        
        // IMPORTANT: Get the actual displayed video element dimensions to match what user sees
        const _video = this.videoFeed.nativeElement;
        const displayedWidth = _video.clientWidth || targetWidth;
        const displayedHeight = _video.clientHeight || targetHeight;
        const displayedAspect = displayedWidth / displayedHeight;
        
        console.log('Dimension check:', {
          photo: `${photoWidth}x${photoHeight} (${photoAspect.toFixed(3)})`,
          target: `${targetWidth}x${targetHeight} (${targetAspect.toFixed(3)})`,
          displayed: `${displayedWidth}x${displayedHeight} (${displayedAspect.toFixed(3)})`,
          note: 'We want to crop photo to match target aspect ratio'
        });
        
        // Create canvas with exact target dimensions (portrait 480x640)
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const context = canvas.getContext('2d');
        
        // Calculate the crop that matches object-fit: cover behavior
        // object-fit: cover scales the image to cover the container while maintaining aspect ratio
        // It centers the image, cropping equally from both sides if needed
        // Target: 480x640 = 0.75 aspect ratio (portrait)
        // We want to extract a rectangular region from the photo with exactly targetAspect ratio
        
        let sourceX = 0;
        let sourceY = 0;
        let sourceWidth: number;
        let sourceHeight: number;
        
        // Calculate what dimensions we need from the source to get the target aspect ratio
        // Strategy: Extract a rectangular region with EXACTLY targetAspect ratio from the photo
        // This replicates object-fit: cover behavior - center crop with correct aspect ratio
        
        if (photoAspect > targetAspect) {
          // Photo is WIDER than target (e.g., 16:9 landscape = 1.778, target 3:4 portrait = 0.75)
          // Need to crop left/right to make it narrower (more portrait)
          // Strategy: Use FULL HEIGHT, calculate narrower width to match target aspect
          // Example: photo 1280x720 (aspect 1.778), target 0.75
          //   sourceHeight = 720 (use all height)
          //   sourceWidth = 720 * 0.75 = 540 (narrower, matches target aspect)
          //   sourceX = (1280 - 540) / 2 = 370 (center horizontally)
          sourceHeight = photoHeight;
          sourceWidth = photoHeight * targetAspect; // Calculate width to match target aspect
          sourceX = (photoWidth - sourceWidth) / 2; // Center horizontally
          sourceY = 0;
        } else {
          // Photo is TALLER/NARROWER than target (e.g., 9:16 portrait = 0.5625, target 3:4 = 0.75)
          // Need to crop top/bottom to make it shorter (wider relative to height)
          // Strategy: Use FULL WIDTH, calculate shorter height to match target aspect
          // Example: photo 720x1280 (aspect 0.5625), target 0.75
          //   sourceWidth = 720 (use all width)
          //   sourceHeight = 720 / 0.75 = 960 (shorter, matches target aspect)
          //   sourceY = (1280 - 960) / 2 = 160 (center vertically)
          sourceWidth = photoWidth;
          sourceHeight = photoWidth / targetAspect; // Calculate height to match target aspect
          sourceX = 0;
          sourceY = (photoHeight - sourceHeight) / 2; // Center vertically
        }
        
        // Verify the crop aspect ratio matches target exactly
        const cropAspect = sourceWidth / sourceHeight;
        const initialAspectDiff = Math.abs(cropAspect - targetAspect);
        
        // Double-check: ensure crop dimensions are valid
        if (sourceWidth > photoWidth || sourceHeight > photoHeight || sourceWidth <= 0 || sourceHeight <= 0) {
          console.error('Invalid crop calculation!', {
            photoWidth, photoHeight, photoAspect,
            sourceWidth, sourceHeight, cropAspect,
            targetAspect
          });
          // Fallback: use centered crop
          if (photoAspect > targetAspect) {
            sourceHeight = photoHeight;
            sourceWidth = Math.min(photoWidth, photoHeight * targetAspect);
          } else {
            sourceWidth = photoWidth;
            sourceHeight = Math.min(photoHeight, photoWidth / targetAspect);
          }
          sourceX = (photoWidth - sourceWidth) / 2;
          sourceY = (photoHeight - sourceHeight) / 2;
        }
        
        // CRITICAL: Ensure crop has EXACTLY the target aspect ratio before rounding
        // Recalculate if needed to ensure perfect aspect ratio match
        const calculatedCropAspect = sourceWidth / sourceHeight;
        if (Math.abs(calculatedCropAspect - targetAspect) > 0.0001) {
          console.warn('Recalculating crop to match exact aspect ratio', {
            before: calculatedCropAspect.toFixed(6),
            target: targetAspect.toFixed(6)
          });
          
          // Recalculate to ensure exact match
          if (photoAspect > targetAspect) {
            sourceHeight = photoHeight;
            sourceWidth = photoHeight * targetAspect;
            sourceX = (photoWidth - sourceWidth) / 2;
            sourceY = 0;
          } else {
            sourceWidth = photoWidth;
            sourceHeight = photoWidth / targetAspect;
            sourceX = 0;
            sourceY = (photoHeight - sourceHeight) / 2;
          }
        }
        
        // Debug logging for mobile debugging
        console.log('Photo capture:', {
          photoDimensions: `${photoWidth}x${photoHeight}`,
          photoAspect: photoAspect.toFixed(3),
          targetDimensions: `${targetWidth}x${targetHeight}`,
          targetAspect: targetAspect.toFixed(3),
          crop: {
            x: Math.round(sourceX),
            y: Math.round(sourceY),
            width: Math.round(sourceWidth),
            height: Math.round(sourceHeight),
            aspectRatio: (sourceWidth / sourceHeight).toFixed(6)
          },
          cropAspect: (sourceWidth / sourceHeight).toFixed(6),
          aspectDiff: initialAspectDiff.toFixed(6),
          shouldBePortrait: targetAspect < 1 ? 'YES' : 'NO',
          calculation: photoAspect > targetAspect ? 'cropping left/right' : 'cropping top/bottom'
        });
        
        // Ensure we have valid crop dimensions
        if (sourceWidth <= 0 || sourceHeight <= 0 || sourceWidth > photoWidth || sourceHeight > photoHeight) {
          console.error('Invalid crop dimensions:', {
            sourceX, sourceY, sourceWidth, sourceHeight,
            photoWidth, photoHeight
          });
          // Fallback: use full photo and let it scale (might stretch, but won't crash)
          sourceX = 0;
          sourceY = 0;
          sourceWidth = photoWidth;
          sourceHeight = photoHeight;
        }
        
        // Ensure all values are integers (canvas drawImage requires integers)
        // CRITICAL: Calculate final crop dimensions to maintain EXACT target aspect ratio
        // Round one dimension first, then calculate the other from aspect ratio to ensure exact match
        let finalSourceX: number;
        let finalSourceY: number;
        let finalSrcWidth: number;
        let finalSrcHeight: number;
        
        // Use the calculated source dimensions as base, but ensure exact aspect ratio
        if (photoAspect > targetAspect) {
          // Photo is wider than target - crop left/right
          // Use FULL photo height, calculate width to match EXACT target aspect ratio
          finalSrcHeight = photoHeight; // Use full height (integer, no rounding needed)
          finalSrcWidth = photoHeight * targetAspect; // Calculate exact width for target aspect
          finalSourceX = (photoWidth - finalSrcWidth) / 2; // Center horizontally
          finalSourceY = 0;
        } else {
          // Photo is taller than target - crop top/bottom
          // Use FULL photo width, calculate height to match EXACT target aspect ratio
          finalSrcWidth = photoWidth; // Use full width (integer, no rounding needed)
          finalSrcHeight = photoWidth / targetAspect; // Calculate exact height for target aspect
          finalSourceX = 0;
          finalSourceY = (photoHeight - finalSrcHeight) / 2; // Center vertically
        }
        
        // Round all values to integers (required by drawImage)
        // CRITICAL: Round source dimensions, but maintain aspect ratio by rounding one and recalculating the other
        if (photoAspect > targetAspect) {
          // Round height first, then recalculate width from aspect ratio
          finalSrcHeight = Math.round(finalSrcHeight);
          finalSrcWidth = Math.round(finalSrcHeight * targetAspect); // Recalculate to maintain aspect
          finalSourceX = Math.round(finalSourceX);
          finalSourceY = Math.round(finalSourceY);
        } else {
          // Round width first, then recalculate height from aspect ratio
          finalSrcWidth = Math.round(finalSrcWidth);
          finalSrcHeight = Math.round(finalSrcWidth / targetAspect); // Recalculate to maintain aspect
          finalSourceX = Math.round(finalSourceX);
          finalSourceY = Math.round(finalSourceY);
        }
        
        // Final verification that crop aspect ratio matches target
        const verifiedCropAspect = finalSrcWidth / finalSrcHeight;
        const finalAspectDiff = Math.abs(verifiedCropAspect - targetAspect);
        
        // Verify dimensions are valid
        if (finalSrcWidth <= 0 || finalSrcHeight <= 0 || 
            finalSrcWidth > photoWidth || finalSrcHeight > photoHeight ||
            finalSourceX < 0 || finalSourceY < 0 ||
            (finalSourceX + finalSrcWidth) > photoWidth ||
            (finalSourceY + finalSrcHeight) > photoHeight) {
          console.error('Invalid final crop dimensions!', {
            finalSourceX, finalSourceY, finalSrcWidth, finalSrcHeight,
            photoWidth, photoHeight,
            targetAspect,
            verifiedCropAspect
          });
          return; // Don't proceed with invalid dimensions
        }
        
        // Log warning if aspect ratio is significantly off
        if (finalAspectDiff > 0.01) {
          console.error('FINAL crop aspect ratio mismatch! This WILL cause distortion!', {
            cropAspect: verifiedCropAspect.toFixed(6),
            targetAspect: targetAspect.toFixed(6),
            diff: finalAspectDiff.toFixed(6),
            sourceWidth: finalSrcWidth,
            sourceHeight: finalSrcHeight,
            photoWidth,
            photoHeight,
            photoAspect: photoAspect.toFixed(3)
          });
        } else if (finalAspectDiff > 0.001) {
          console.warn('Minor aspect ratio difference (rounding):', {
            cropAspect: verifiedCropAspect.toFixed(6),
            targetAspect: targetAspect.toFixed(6),
            diff: finalAspectDiff.toFixed(6)
          });
        }
        
        // Draw the cropped and scaled image to match target dimensions
        // Use imageSmoothingEnabled to ensure high quality scaling
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        
        // CRITICAL: Draw without stretching - maintain exact aspect ratio
        // The source crop already has the correct aspect ratio (targetAspect)
        // We draw it to exactly match target dimensions (480x640)
        context.drawImage(
          photo,
          finalSourceX, finalSourceY, finalSrcWidth, finalSrcHeight,  // Source rectangle (from photo) - MUST have targetAspect
          0, 0, targetWidth, targetHeight  // Destination rectangle (target canvas) - MUST be exact target dimensions
        );
        
        // Verify final canvas dimensions and aspect ratio
        if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
          console.error('Canvas dimensions mismatch!', {
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            targetWidth,
            targetHeight
          });
        }
        
        const canvasAspect = canvas.width / canvas.height;
        if (Math.abs(canvasAspect - targetAspect) > 0.001) {
          console.error('Canvas aspect ratio is wrong!', {
            canvasAspect: canvasAspect.toFixed(3),
            targetAspect: targetAspect.toFixed(3),
            diff: Math.abs(canvasAspect - targetAspect).toFixed(3)
          });
        }
        
        canvas.toBlob((blob) => {
          this.photo.emit(blob);
        }, 'image/jpeg', 1);
      };

      if (this.photoRecorder && !this.isSafari) {
        // NOTE: Used grabFrame instead of takePhoto on purpose.
        // Putting it through a canvas and getting the blob through it
        // aligned the image to the correct orientation.
        // getPhoto() now properly handles object-fit: cover cropping
        this.photoRecorder.grabFrame().then(photo => {
          getPhoto(photo);
        });
      } else {
        // Fallback for browsers without ImageCapture API
        // Create a temporary canvas from the video element
        const tempCanvas = document.createElement('canvas');
        const _video = this.videoFeed.nativeElement;
        const videoTrack = this.camera.stream.getVideoTracks()[0];
        
        // Get actual video stream dimensions (native video size)
        let videoWidth: number, videoHeight: number;
        if (videoTrack && videoTrack.getSettings) {
          const settings = videoTrack.getSettings();
          videoWidth = settings.width || _video.videoWidth;
          videoHeight = settings.height || _video.videoHeight;
        } else {
          videoWidth = _video.videoWidth;
          videoHeight = _video.videoHeight;
        }
        
        // Ensure we have valid dimensions
        if (!videoWidth || !videoHeight || videoWidth === 0 || videoHeight === 0) {
          console.error('Invalid video dimensions:', videoWidth, videoHeight);
          return;
        }
        
        // Create a temporary canvas with native video dimensions
        tempCanvas.width = videoWidth;
        tempCanvas.height = videoHeight;
        const tempContext = tempCanvas.getContext('2d');
        
        // Draw the full video frame to temp canvas
        // This gives us the raw video frame which we'll then crop in getPhoto()
        tempContext.drawImage(_video, 0, 0, videoWidth, videoHeight);
        
        // Pass the canvas to getPhoto() which will handle the object-fit: cover crop
        getPhoto(tempCanvas);
      }
    });
  }

  @Input() set recordVideo(recordVideo: Observable<number>) {
    if (this.videoSubscription) {
      this.videoSubscription.unsubscribe();
    }

    this.videoSubscription = recordVideo.subscribe((timeFrame) => {
      if (this.videoRecorder) {
        const chunks = [];
        let blobType = '';

        this.videoRecorder.ondataavailable = (event) => {
            let data = event.data;
            // Firefox returns a File instead of a Blob object if the time frame is too big.
            // Just turn it back into a Blob to keep it consistent as its what we expect across the app.
            if (data instanceof File) {
              data = new Blob([data], {type: data.type});
            }

            if (data.type) {
              blobType = data.type;
            }

            if (data && data.size > 0) {
              chunks.push(data);
            }

            this.videoRecorder.stop();
        };

        this.videoRecorder.onstop = () => {
          const res = new Blob(chunks, {type: blobType});
          this.video.emit(res);
        };

        this.videoRecorder.start(timeFrame);
      } else {
        const settings = this.camera.stream.getVideoTracks()[0].getSettings(),
          frames = [],
          timer = interval(1000 / 30);
        const canvas = document.createElement('canvas');
        canvas.width = settings.width;
        canvas.height = settings.height;
        const context = canvas.getContext('2d');

        const timerSub = timer.subscribe((index) => {
          context.drawImage(this.videoFeed.nativeElement, 0, 0);
          canvas.toBlob((blob) => {
            frames[index] = blob;
          }, 'image/jpeg', 0.3);  // Have to try and balance quality and blob size
        });

        setTimeout(() => {
          timerSub.unsubscribe();
          const data = new Blob(frames, { type: 'video/webm' });
          this.video.emit(data);
        }, timeFrame);
      }
    });
  }

}

