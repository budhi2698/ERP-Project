import packageInfo from '../../package.json';

export const environment = {
  appVersion: packageInfo.version,
  production: false,
  apiUrl: 'http://192.168.124.43:8080',
  leaveApiUrl: 'http://192.168.124.43:8085/api/leave',
  payrollApiUrl: 'http://192.168.124.43:8083',
  transferApiUrl: 'http://192.168.124.43:8081',
  documentUploadUrl:'http://192.168.124.43:8088',
  geminiApiKey: 'AIzaSyCnoIDiqK0N2pHx4W4psCpp3mYXRA-SW94',
};
