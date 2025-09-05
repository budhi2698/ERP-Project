// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

// environment.ts
import packageInfo from '../../package.json';

export const environment = {
  appVersion: packageInfo.version,
  production: false,
  // apiUrl: 'http://192.168.124.43:8080',
  // leaveApiUrl: 'http://192.168.124.43:8085/api/leave',
  // payrollApiUrl: 'http://192.168.124.43:8083',
  // transferApiUrl: 'http://192.168.124.43:8081',
  // documentUploadUrl:'http://192.168.124.43:8088',
   apiUrl: 'http://192.168.137.76:8080',
  leaveApiUrl: 'http://localhost:8085/api/leave',
  payrollApiUrl: 'http://192.168.137.76:8083',
  transferApiUrl: 'http://localhost:8081',
  documentUploadUrl:'http://localhost:8088',
  geminiApiKey: 'AIzaSyCnoIDiqK0N2pHx4W4psCpp3mYXRA-SW94',
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
