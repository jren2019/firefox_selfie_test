import { Component, OnInit, ViewChild, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Subject } from 'rxjs';
import { SelfieService } from './selfie.service';

@Component({
  selector: 'app-selfie',
  templateUrl: './selfie.component.html',
  styleUrls: ['./selfie.component.scss']
})
export class SelfieComponent implements OnInit, OnDestroy {

  @ViewChild('selfie', { static: true }) selfie: any;

  takePhoto: Subject<void> = new Subject<void>();

  error: string;
  errorMessage: string;

  open: boolean;

  photo = null;

  countdownTimer: any;
  countdown: number;
  flashCamera: boolean;
  sending: boolean;

  constructor(
    private selfieService: SelfieService,
    private cd: ChangeDetectorRef
  ) { }

  ngOnInit() {
    this.error = '';
    this.errorMessage = '';
    this.open = true;
    this.photo = null;
    this.countdownTimer = null;
    this.countdown = 3;
    this.flashCamera = false;
    this.sending = false;
  }

  ngOnDestroy() {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.takePhoto.complete();
  }

  retakePhoto() {
    this.photo = null;
    this.errorMessage = null;
    this.countdownTimer = null;
    this.countdown = 3;
    this.flashCamera = false;
    window.scrollTo(0, 0);
  }

  startCountdown() {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.countdown = 3;
    this.countdownTimer = setInterval(() => {
      if (this.countdown <= 0) {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
        this.flashCamera = false;
        console.log('Triggering photo capture...');
        this.takePhoto.next();
      } else if (this.countdown === 1) {
        this.flashCamera = true;
        this.countdown -= 1;
      } else {
        this.countdown -= 1;
      }
    }, 1000);
  }

  getPhoto(photo: Blob) {
    console.log('Photo received:', photo);
    this.photo = photo;
    if (this.selfie && this.selfie.nativeElement) {
      this.selfie.nativeElement.src = window.URL.createObjectURL(this.photo);
    }
    this.errorMessage = '';
    this.flashCamera = false;
    window.scrollTo(0, 0);
    this.cd.detectChanges();
  }

  catchError(error: any) {
    this.error = 'Could not find Camera\n\n';
    this.error += JSON.stringify(error);
  }

  sendPhoto() {
    if (this.photo) {
      this.sending = true;
      // Use a FileReader to base64 encode the blob
      const fileReader = new FileReader();
      fileReader.onloadend = () => {
        const selfie = (fileReader.result as string).split(',')[1];
        
        // Save to sessionStorage
        sessionStorage.setItem('selfie_photo', selfie);
        
        // Log the base64 data (first 100 chars for debugging)
        console.log('Selfie base64 (first 100 chars):', selfie.substring(0, 100));
        console.log('Selfie base64 length:', selfie.length);
        
        // Also save the blob URL for inspection
        const blobUrl = window.URL.createObjectURL(this.photo);
        console.log('Selfie blob URL:', blobUrl);
        
        // Create a download link for the captured image
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = 'captured-selfie-firefox.jpg';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        this.selfieService.sendSelfie(selfie).subscribe({
          next: (data: any) => {
            console.log('Selfie sent successfully:', data);
            const challenges = [];
            for (const challenge of data.items) {
              challenges.push({
                type: challenge.type,
                id: challenge.id
              });
            }
            sessionStorage.setItem('challenges', JSON.stringify(challenges));
            sessionStorage.setItem('attempt', data.attempt);
            sessionStorage.setItem('maxAttempts', data.maxAttempts);
            alert('Selfie sent successfully! Check console and downloaded file for details.');
            this.sending = false;
          },
          error: (error: any) => {
            console.error('Error sending selfie:', error);
            this.sending = false;
            this.errorMessage = 'Error sending selfie: ' + JSON.stringify(error);
          }
        });
      };
      fileReader.readAsDataURL(this.photo);
    }
  }
}

