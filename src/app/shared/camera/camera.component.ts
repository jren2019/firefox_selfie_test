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
          _video.src = URL.createObjectURL(stream);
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
        const canvas = document.createElement('canvas');
        canvas.width = this.width;
        canvas.height = this.height;
        const context = canvas.getContext('2d');

        const portrait = this.width < this.height;
        const gotPortrait = photo.width < photo.height;

        // If they used the same orientation, we don't need to do anything
        if (portrait === gotPortrait) {
          context.drawImage(photo, 0, 0, photo.width, photo.height, 0, 0, this.width, this.height);
        } else {
          // we have to get a cut out of what we need from the photo
          let x, y, aspectRatio, width, height, interimContext;
          const interimCanvas = document.createElement('canvas');

          if (portrait) {
            // We want portrait
            aspectRatio = this.width / this.height;
            height = photo.height;
            width = height * aspectRatio;
            interimCanvas.width = width;
            interimCanvas.height = height;
            x = (photo.width / 2) - (width / 2);
            y = 0;
          } else {
            // We want landscape
            aspectRatio = this.height / this.width;
            width = photo.width;
            height = width * aspectRatio;
            interimCanvas.width = width;
            interimCanvas.height = height;
            x = 0;
            y = (photo.height / 2) - (height / 2);
          }
          // Use an interim canvas to get an image with the correct aspect ratio and no black bars
          interimContext = interimCanvas.getContext('2d');
          interimContext.drawImage(photo, x, y, width, height, 0, 0, width, height);

          // Just scale the interim canvas onto the end canvas so we have the correct resolution
          context.drawImage(interimCanvas, 0, 0, interimCanvas.width, interimCanvas.height, 0, 0, this.width, this.height);
        }
        canvas.toBlob((blob) => {
          this.photo.emit(blob);
        }, 'image/jpeg', 1);
      };

      if (this.photoRecorder && !this.isSafari) {
        // NOTE: Used grabFrame instead of takePhoto on purpose.
        // Putting it through a canvas and getting the blob through it
        // aligned the image to the correct orientation.
        this.photoRecorder.grabFrame().then(photo => getPhoto(photo));
      } else {
        const canvas = document.createElement('canvas');
        const videoTrack = this.camera.stream.getVideoTracks()[0];
        if (videoTrack.getSettings) {
          const settings = videoTrack.getSettings();
          canvas.width = settings.width;
          canvas.height = settings.height;
        } else {
          const _video = this.videoFeed.nativeElement;
          canvas.width = _video.videoWidth;
          canvas.height = _video.videoHeight;
        }
        const context = canvas.getContext('2d');
        context.drawImage(this.videoFeed.nativeElement, 0, 0);
        getPhoto(canvas);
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

