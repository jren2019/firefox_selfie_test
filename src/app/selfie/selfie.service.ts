import { Injectable } from '@angular/core';
import { Subject, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class SelfieService {

  constructor() { }

  sendSelfie(b64Selfie: string): Observable<any> {
    // Mock service that simulates the API call
    const subject = new Subject<any>();
    
    // Simulate API delay
    setTimeout(() => {
      // Simulate successful response
      subject.next({
        items: [
          { type: 'blink', id: '1' },
          { type: 'nod', id: '2' }
        ],
        attempt: 1,
        maxAttempts: 3
      });
    }, 500);
    
    return subject.asObservable();
  }
}

