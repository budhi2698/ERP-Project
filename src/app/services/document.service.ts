import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AuthService } from 'src/app/core/services/auth.service';

@Injectable({ providedIn: 'root' })
export class DocumentService {
  private readonly uploadUrl = `${environment.apiUrl}/api/v1/documents/upload`;

  constructor(private http: HttpClient, private authService: AuthService) {}

  private mapRoleToHeader(roleName?: string): string {
    const role = (roleName || '').toUpperCase();
    if (role.includes('ADMIN')) return 'ADMIN';
    if (role.includes('HR')) return 'HR';
    if (role.includes('MANAGER')) return 'MANAGER';
    return 'EMPLOYEE';
  }

  uploadDocument(params: {
    file: File;
    documentTypeId: string;
    documentOwnerId: string;
    documentName?: string;
  }): Observable<any> {
    const currentUser = this.authService.currentUserValue;
    const userId = currentUser?.userId || currentUser?.empId || '';
    const roleHeader = this.mapRoleToHeader(currentUser?.roleName);

    const formData = new FormData();
    formData.append('file', params.file);
    formData.append('documentTypeId', params.documentTypeId);
    formData.append('documentOwnerId', params.documentOwnerId);
    if (params.documentName) {
      formData.append('documentName', params.documentName);
    }

    const headers = new HttpHeaders({
      'X-User-ID': userId,
      'X-User-Role': roleHeader
    });

    return this.http.post(this.uploadUrl, formData, { headers });
  }
}


