import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

export interface DocumentType {
  id: string;
  typeName: string;
  deptId: string;
  isActive: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
}

@Injectable({
  providedIn: 'root'
})
export class DocumentTypeService {
  private apiUrl = `${environment.apiUrl}/api/v1/document-types`;

  constructor(private http: HttpClient) {}

  getAllDocumentTypes(): Observable<DocumentType[]> {
    return this.http.get<DocumentType[]>(this.apiUrl);
  }

  getDocumentTypeById(id: string): Observable<DocumentType> {
    return this.http.get<DocumentType>(`${this.apiUrl}/${id}`);
  }

  createDocumentType(documentType: Omit<DocumentType, 'id' | 'createdAt'>): Observable<DocumentType> {
    return this.http.post<DocumentType>(this.apiUrl, documentType);
  }

  updateDocumentType(id: string, documentType: Partial<DocumentType>): Observable<DocumentType> {
    return this.http.put<DocumentType>(`${this.apiUrl}/${id}`, documentType);
  }

  deleteDocumentType(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
