import { Injectable } from '@angular/core';
import { Subject, BehaviorSubject } from 'rxjs';


@Injectable({
  providedIn: 'root'
})
export class CameraService {

  private camera_ids: string[] = [];
  private selected_camera_id: string = null;
  private canChange = true;

  private activateStreamSrc = new Subject<MediaStream | Error>();
  activateStream = this.activateStreamSrc.asObservable();
  stream: any = null;

  private countSrc = new BehaviorSubject<number>(0);
  count = this.countSrc.asObservable();

  constructor() {
    // The unsupported component uses this service to close any open streams,
    // but it may be unsupported because it cant use the camera.
    // Just do a little check so we don't try to use getDeviceIds()
    if ((<any>navigator).mediaDevices) {
      this.getDeviceIds();
      navigator.mediaDevices.ondevicechange = this.getDeviceIds;
    }
  }

  stop() {
    if (!this.stream)
      return;
    let tracks:any = this.stream.getTracks();
    for (let n=0; n < tracks.length; n++) {
      if (tracks[n].enabled)
        tracks[n].onended = null;
        tracks[n].stop();
    }
    this.stream = null;
  }

  start(changing: boolean = false) {
    this.canChange = false;
    if (this.stream && !changing) {
      // if we can active an existing stream do that so we don't need to ask
      // for permission (this generally happens on re-entry to the camera
      this.activateStreamSrc.next(this.stream);
    } else {
      // if we are changing cameras or we have not loaded a camera yet then we
      // need to stop any streams before changing & call getUserMedia which
      // will ask the user for permission
      this.stop();

      let videoConstraints: Object;
      if (this.selected_camera_id !== null)
        // use a specific camera is we have selected one
        videoConstraints = {deviceId: {exact: this.selected_camera_id}};
      else
        // if we have no camera preference yet get the one most likely to face the user
        videoConstraints = {facingMode: 'user'};
      navigator.mediaDevices.getUserMedia(<MediaStreamConstraints>{video: videoConstraints, audio: false})
      .then((stream) => {
        // if we have not selected a camera id get it from the track (note for
        // some stupid reason Firefox does not implement this standard so this
        // can fail and were left to just guess at the first one !!!)
        if (this.selected_camera_id === null) {
          let deviceId = stream.getVideoTracks().map((track) => track.getSettings().deviceId)[0];
          if (deviceId)
            this.selected_camera_id = deviceId;
          else if (this.camera_ids.length > 0)
            this.selected_camera_id = this.camera_ids[0];
        }

        this.getBadDeviceIds().then((badDeviceIds: string[]) => {
          // Get rid of the bad device ids from our camera ids
          this.camera_ids = this.camera_ids.filter(x => !badDeviceIds.includes(x));
          this.countSrc.next(this.camera_ids.length);

          this.stream = stream

          if (this.camera_ids.length === 0) {
            this.stop();
            console.error('No cameras detected');
            return;
          }

          // The above Firefox issue means that the selected camera id may not actually
          // be the current camera, so lets also check the label of the current track.
          if (badDeviceIds.includes(this.selected_camera_id) ||
              stream.getVideoTracks().some((track) => this.isBlacklisted(track.label))) {
            this.canChange = true;
            this.next();
            return;
          }

          if (this.stream.getVideoTracks) {
            this.stream.getVideoTracks()[0].onended = () => this.activateStreamSrc.next(new Error('Video is dead'));
          }

          this.activateStreamSrc.next(stream)
        }).catch(error => console.error(error));
      })
      .catch((error) => this.activateStreamSrc.next(error));
    }
  }

  next() {
    if (!this.canChange) return false;
    // This will be set in the start function but
    // just put one here too so we don't set any of this stuff
    this.canChange = false;

    if (this.selected_camera_id === null)
      return;

    let idx:number = this.camera_ids.indexOf(this.selected_camera_id);

    if (++idx >= this.camera_ids.length)
      idx = 0;
    this.selected_camera_id = this.camera_ids[idx];
    this.start(true);
  }

  getBadDeviceIds() {
    return navigator.mediaDevices.enumerateDevices().then((devices) => {
      return devices.filter(
        (dev) => {
          if (dev.kind === 'videoinput') {
            if (this.isBlacklisted(dev.label)) return true
          }
        }
      ).map((dev) => dev.deviceId);
    }).catch((error) => {
      console.log(error);
    });
  }

  isBlacklisted(deviceName: string) {
    for (let badCam of ["ManyCam", "YouCam", "Yawcam", "WebCam Toy", "Face Swap",
                        "SplitCam", " IR ", "infrared", "BLOCK_WEBCAM2", "BLOCK_WEBCAM3"]) {
      if (deviceName.toLowerCase().includes(badCam.toLowerCase())) return true
    }
    return false;
  }

  getDeviceIds(_: any = null) {
    // get a list of all the cameras on the system so we can allow the user to
    // cycle through them
    navigator.mediaDevices.enumerateDevices().then((devices) => {
      this.camera_ids = devices.filter((dev) => dev.kind === 'videoinput').map((dev) => dev.deviceId);
      this.countSrc.next(this.camera_ids.length);
    }).catch((error) => {
      console.log(error);
    });
  }

  readyToChange() {
    this.canChange = true;
  }

}

