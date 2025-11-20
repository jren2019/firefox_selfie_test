import { BrowserModule } from '@angular/platform-browser';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AppComponent } from './app.component';
import { CameraComponent } from './shared/camera/camera.component';
import { SelfieComponent } from './selfie/selfie.component';

@NgModule({
  declarations: [
    AppComponent,
    CameraComponent,
    SelfieComponent
  ],
  imports: [
    BrowserModule,
    FormsModule
  ],
  providers: [],
  bootstrap: [AppComponent]
})
export class AppModule { }

