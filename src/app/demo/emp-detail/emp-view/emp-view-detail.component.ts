import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpErrorResponse, HttpEventType, HttpHeaders } from '@angular/common/http';
import { environment } from 'src/environments/environment';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { CommonModule, NgIf } from '@angular/common';
import { catchError, map, of, switchMap, throwError } from 'rxjs';
import { DomSanitizer } from '@angular/platform-browser';
import { NgbNavModule } from '@ng-bootstrap/ng-bootstrap';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AuthService, User } from 'src/app/core/services/auth.service';

interface Employee {
  empId: string;
  empCode: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  maritalStatus: string;
  nationality: string;
  cidNumber: string;
  orgId?: string;
  orgName?: string;
  hireDate: string;
  employmentStatus: string;
  employmentType: string;
  email: string;
  department: string;
  location: string;
  positionName?: string;
  positionId?: string;
  deptId?: string;
  branchId?: string;
  shiftId?: string;
  shiftName?: string;
  shiftStartTime?: string;
  shiftEndTime?: string;
  gradeId?: string;
  gradeName?: string;
  gradeCode?: string;
  basicSalary?: number;
  maxSalary?: number;
  salaryStructures?: any[];
  address?: any;
  bankDetail?: any;
  qualification?: {
    qualificationId?: string;
    qualificationType:string;
    institutionName: string;
    degreeName: string;
    specialization: string;
    yearOfCompletion: number;
  };
  additionalEducations?: {
    qualificationId?: string;
    institutionName: string;
    degreeName: string;
    specialization: string;
    yearOfCompletion: number;
  }[];
  contact?: any;
  profileImage?: string;
}

interface Department {
  dept_id: string;
  dept_name: string;
}

interface Position {
  positionId: string;
  positionName: string;
  deptId?: string;
}

interface Branch {
  branchId: string;
  branchName: string;
}

interface Grade {
  gradeId: string;
  gradeName: string;
  gradeCode: string;
  minSalary: number;
  maxSalary: number;
}

interface Organization {
  orgId: string;
  orgName: string;
}

interface DocumentType {
  id: string;
  typeName: string;
  deptId: string;
  isActive: boolean;
  createdAt: string;
  createdBy: string;
  description?: string;
}

interface EmployeeDocument {
  documentId: string;
  documentName: string;
  documentTypeId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadDate: string;
  uploadedBy: string;
  empId: string;
}

@Component({
  selector: 'app-emp-view-detail',
  templateUrl: './emp-view-detail.component.html',
  styleUrls: ['./emp-view-detail.component.scss'],
  providers: [DatePipe, CurrencyPipe],
  standalone: true,
  imports: [CommonModule, NgIf, NgbNavModule]
})
export class EmployeeViewComponent implements OnInit {
tabs = [
    { id: 'grade', label: 'Grade', icon: 'bi bi-award' },
    { id: 'address', label: 'Address', icon: 'bi bi-house-door' },
    { id: 'bank', label: 'Bank', icon: 'bi bi-bank' },
    { id: 'education', label: 'Education', icon: 'bi bi-book' },
    { id: 'contact', label: 'Contact', icon: 'bi bi-telephone' },
    { id: 'document', label: 'Documents', icon: 'bi bi-file-earmark' }
  ];
  activeTab = 'personal';
  employee: Employee | null = null;
  isLoading = true;
  errorMessage = '';
  selectedFile: File | null = null;
  profileImageUrl: string | null = null;
  isUploading = false;
  organizations: Organization[] = [];
  selectedOrgId: string = '';
  departments: Department[] = [];
  positions: Position[] = [];
  branches: Branch[] = [];
  grades: Grade[] = [];
  currentUser: User | null = null;
  canEditEmployee = false;
  canViewSensitiveInfo = false;
  currentUserEmpCode = '';

  // Method for tab navigation
  selectTab(tabId: string): void {
  this.activeTab = tabId;
  // ADD THIS: Load documents when documents tab is selected
  if (tabId === 'document' && this.employee) {
    this.loadEmployeeDocuments(this.employee.empId);
  }
}

  // Add these properties to your component class
  formDepartments: Department[] = [];
  filteredPositions: Position[] = [];
  isSaving = false;
  shifts: any[] = [];
  
   // Document related properties
  employeeDocuments: EmployeeDocument[] = [];
  documentTypes: DocumentType[] = [];
  showUploadModal = false;
  uploadDocumentTypeId: string = '';
  uploadDocumentName: string = '';
  uploadSelectedFiles: File[] = [];
  isDragOver = false;
  isUploadingDocument = false;
  uploadErrorMessage = '';
  uploadSuccessMessage = '';
  isLoadingDocumentTypes = false;
  isLoadingDocuments = false;
  documentsErrorMessage = '';

  currentPage = 1;
pageSize = 3; 
  
  private apiUrl = `${environment.apiUrl}/api/v1/employees`;
  private deptApiUrl = `${environment.apiUrl}/api/v1/departments`;
  private positionApiUrl = `${environment.apiUrl}/api/v1/job-positions`;
  private branchApiUrl = `${environment.apiUrl}/api/v1/branches`;
  private gradeApiUrl = `${environment.apiUrl}/api/v1/job-grades`;
  private readonly orgApiUrl = `${environment.apiUrl}/api/v1/organizations`;
  private readonly shiftApiUrl = `${environment.apiUrl}/api/v1/shifts`;
   private readonly documentApiUrl = `${environment.apiUrl}/api/v1/documents`;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient,
    private datePipe: DatePipe,
    private sanitizer: DomSanitizer,
    private authService: AuthService
  ) {
  }
get totalPages(): number {
  return Math.ceil((this.employeeDocuments?.length || 0) / this.pageSize);
}

// Get documents for current page
getPaginatedDocuments(): EmployeeDocument[] {
  if (!this.employeeDocuments || this.employeeDocuments.length === 0) {
    return [];
  }
  
  const startIndex = (this.currentPage - 1) * this.pageSize;
  return this.employeeDocuments.slice(startIndex, startIndex + this.pageSize);
}

// Navigate to next page
nextPage(): void {
  if (this.currentPage < this.totalPages) {
    this.currentPage++;
  }
}

// Navigate to previous page
previousPage(): void {
  if (this.currentPage > 1) {
    this.currentPage--;
  }
}
  ngOnInit(): void {
   
    this.loadDocumentTypes();
  this.checkPermissions();

  const empIdFromRoute = this.route.snapshot.paramMap.get('empId');
  const userData: any = localStorage.getItem('currentUser');
  const formattedData: any = JSON.parse(userData);

  const empId = empIdFromRoute || formattedData?.empId;

  if (!empId) {
    this.handleMissingIdError();
    return;
  }

  this.loadReferenceData()
    .then(() => {
      // Load profile image first
      this.loadProfileImage(empId);
      
      if (this.authService.isAdmin()) {
        this.loadEmployeeDataForAdmin(empId);
      } else {
        this.loadEmployeeById(empId);
      }
    })
    .catch(error => {
      console.error('Error loading reference data:', error);
      this.isLoading = false;
      this.errorMessage = 'Failed to load required data';
      this.employee = null;
    });
}


loadEmployeeDocuments(empId: string): void {
  console.log('Loading documents for employee:', empId);
  console.log('Is admin:', this.authService.isAdmin());
  console.log('Current employee:', this.employee);
  this.currentPage = 1;

  if (!empId) {
    console.error('No employee ID provided');
    this.employeeDocuments = [];
    return;
  }

  this.isLoadingDocuments = true;
  this.documentsErrorMessage = '';

  // Check if current user is admin - if so, use the employee's ID in the header
  if (this.authService.isAdmin()) {
    console.log('Admin user detected, using employee ID in header:', empId);
    
    const headers = new HttpHeaders({
      'X-User-ID': empId  // Use the employee's ID instead of current user's ID
    });

    console.log('Making request to:', `${environment.apiUrl}/api/v1/documents/my-documents`);
    console.log('Headers:', headers);

    this.http.get<any[]>(`${environment.apiUrl}/api/v1/documents/my-documents`, { headers })
      .pipe(
        catchError(error => {
          console.error('API Error:', error);
          console.error('Error status:', error.status);
          console.error('Error message:', error.message);
          this.isLoadingDocuments = false;
          this.documentsErrorMessage = 'Failed to load documents';
          return of([]);
        })
      )
      .subscribe({
        next: (documents) => {
          this.isLoadingDocuments = false;
          console.log('Documents loaded as admin:', documents);
          this.employeeDocuments = this.transformDocuments(documents || []);
          console.log('Transformed documents:', this.employeeDocuments);
        },
        error: (error) => {
          this.isLoadingDocuments = false;
          this.documentsErrorMessage = 'Failed to load documents';
          console.error('Subscription Error:', error);
          this.employeeDocuments = [];
        }
      });
  } else {
    // Regular user - check if they're viewing their own profile
    const currentUser = this.authService.currentUserValue;
    const userId = currentUser?.userId || currentUser?.empId || '';
    
    console.log('Current user ID:', userId);
    console.log('Target employee ID:', empId);
    
    if (userId !== empId) {
      this.isLoadingDocuments = false;
      this.documentsErrorMessage = 'You can only view your own documents';
      this.employeeDocuments = [];
      return;
    }

    // User is viewing their own profile - use their own ID
    const headers = new HttpHeaders({
      'X-User-ID': userId
    });

    console.log('Making request to:', `${environment.apiUrl}/api/v1/documents/my-documents`);
    console.log('Headers:', headers);

    this.http.get<any[]>(`${environment.apiUrl}/api/v1/documents/my-documents`, { headers })
      .pipe(
        catchError(error => {
          console.error('API Error:', error);
          console.error('Error status:', error.status);
          console.error('Error message:', error.message);
          this.isLoadingDocuments = false;
          this.documentsErrorMessage = 'Failed to load documents';
          return of([]);
        })
      )
      .subscribe({
        next: (documents) => {
          this.isLoadingDocuments = false;
          console.log('Documents loaded for own profile:', documents);
          this.employeeDocuments = this.transformDocuments(documents || []);
          console.log('Transformed documents:', this.employeeDocuments);
        },
        error: (error) => {
          this.isLoadingDocuments = false;
          this.documentsErrorMessage = 'Failed to load documents';
          console.error('Subscription Error:', error);
          this.employeeDocuments = [];
        }
      });
  }
}
loadEmployeeById(empId: string): void {
  this.isLoading = true;
  this.errorMessage = '';

  this.http.get<any>(`${this.apiUrl}/${empId}`).subscribe({
    next: (response) => {
      this.isLoading = false;
      if (!response) {
        this.errorMessage = 'Employee not found';
        return;
      }
      this.employee = this.transformResponse(response);
      // ADD THIS LINE: Load documents after employee data is loaded
      this.loadEmployeeDocuments(empId);
    },
    error: (error) => {
      this.isLoading = false;
      console.error('Error loading employee:', error);
      this.errorMessage = error.message || 'Failed to fetch employee details';
      this.employee = null;
    }
  });
}

private loadEmployeeDataForAdmin(empId: string): void {
  this.isLoading = true;
  this.errorMessage = '';

  const headers = new HttpHeaders({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${this.authService.getToken()}`
  });

  this.http.get<any>(`${this.apiUrl}/${empId}`, { headers }).subscribe({
    next: (response) => {
      this.isLoading = false;
      if (!response) {
        this.errorMessage = 'Employee not found';
        return;
      }
      this.employee = this.transformResponse(response);
      // ADD THIS LINE: Load documents after employee data is loaded
      this.loadEmployeeDocuments(empId);
    },
    error: (error) => {
      this.isLoading = false;
      console.error('Full error:', error);
      if (error instanceof HttpErrorResponse) {
        console.error('Error status:', error.status);
        console.error('Error body:', error.error);
      }
      this.errorMessage = error.error?.message || error.message || 'Failed to fetch employee details';
      this.employee = null;
    }
  });
}
// Transform the API response to match your EmployeeDocument interface
private transformDocuments(documents: any[]): EmployeeDocument[] {
  return documents.map(doc => ({
    documentId: doc.id,
    documentName: doc.documentName,
    documentTypeId: doc.documentTypeId,
    fileName: doc.originalFilename,
    fileType: doc.mimeType,
    fileSize: doc.fileSize,
    uploadDate: doc.uploadDate,
    uploadedBy: doc.uploadedBy,
    empId: doc.documentOwnerId
  }));
}

  loadDocumentTypes(): void {
    this.isLoadingDocumentTypes = true;
    this.http.get<DocumentType[]>(`${environment.apiUrl}/api/v1/document-types`)
      .subscribe({
        next: (types) => {
          this.documentTypes = types || [];
          this.isLoadingDocumentTypes = false;
        },
        error: (error) => {
          console.error('Error loading document types:', error);
          this.documentTypes = [];
          this.isLoadingDocumentTypes = false;
        }
      });
  }

  getDocumentTypeName(typeId: string): string {
    const type = this.documentTypes.find(t => t.id === typeId);
    return type ? type.typeName : 'Unknown';
  }

 openUploadModal(): void {
    this.showUploadModal = true;
    this.resetUploadForm();
  }

  closeUploadModal(): void {
  this.showUploadModal = false;
  this.resetUploadForm();
}

// Add this method if it doesn't exist
resetUploadForm(): void {
  this.uploadDocumentTypeId = '';
  this.uploadDocumentName = '';
  this.uploadSelectedFiles = [];
  this.uploadErrorMessage = '';
  this.uploadSuccessMessage = '';
  this.isDragOver = false;
}


onUploadFileChange(event: any): void {
    const files = event.target.files;
    if (files && files.length > 0) {
      this.processSelectedFiles(files);
    }
  }

 onFileDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = false;
    
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.processSelectedFiles(files);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = false;
  }

processSelectedFiles(files: FileList): void {
    this.uploadErrorMessage = '';
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      
      // Validate file type
      const validTypes = [
        'application/pdf', 
        'application/msword', 
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'image/jpeg',
        'image/jpg',
        'image/png'
      ];
      
      if (!validTypes.includes(file.type)) {
        this.uploadErrorMessage = `File type not supported: ${file.name}`;
        continue;
      }
      
      // Validate file size (10MB max)
      if (file.size > 10 * 1024 * 1024) {
        this.uploadErrorMessage = `File too large: ${file.name}. Max size is 10MB.`;
        continue;
      }
      
      this.uploadSelectedFiles.push(file);
    }
  }

  removeSelectedUploadFile(index: number): void {
    this.uploadSelectedFiles.splice(index, 1);
  }

  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }



submitDocumentUpload(): void {
  this.uploadErrorMessage = '';
  this.uploadSuccessMessage = '';

  // Enhanced validation
  if (!this.employee?.empId) {
    this.uploadErrorMessage = 'Missing employee ID.';
    return;
  }
  
  // Check if uploadDocumentTypeId is truthy and not empty string
  if (!this.uploadDocumentTypeId || this.uploadDocumentTypeId.trim() === '') {
    this.uploadErrorMessage = 'Please select a document type.';
    return;
  }
  
  // Additional debug logging
  console.log('Selected document type ID:', this.uploadDocumentTypeId);
  console.log('Document types available:', this.documentTypes);
  
  if (this.uploadSelectedFiles.length === 0) {
    this.uploadErrorMessage = 'Please select at least one file.';
    return;
  }

  if (this.uploadSelectedFiles.length === 0) {
    this.uploadErrorMessage = 'Please select at least one file.';
    return;
  }

  this.isUploadingDocument = true;

  // Get user info
  const currentUser = this.authService.currentUserValue;
  const userId = currentUser?.userId || currentUser?.empId || '';
  const roleHeader = currentUser?.roleName || '';

  // Create headers WITHOUT Content-Type (let browser set it for FormData)
  const headers = new HttpHeaders()
    .set('X-User-ID', userId)
    .set('X-User-Role', roleHeader);

  const uploadNext = (idx: number) => {
    if (idx >= this.uploadSelectedFiles.length) {
      this.isUploadingDocument = false;
      this.uploadSuccessMessage = 'All documents uploaded successfully.';
      setTimeout(() => {
        // Do not auto-open any other modal after manual upload
        this.closeUploadModal();
      }, 1200);
      return;
    }

    const file = this.uploadSelectedFiles[idx];
    
    // Validate file type
    if (!this.validateFileType(file)) {
      this.uploadErrorMessage = `Invalid file type: ${file.name}. Supported formats: PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG, PNG`;
      this.isUploadingDocument = false;
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentTypeId', this.uploadDocumentTypeId);
    formData.append('documentOwnerId', this.employee.empId);
    
    if (this.uploadDocumentName) {
      formData.append('documentName', this.uploadDocumentName);
    }

    console.log('Uploading file:', file.name);
    console.log('Document Type ID:', this.uploadDocumentTypeId);
    console.log('Employee ID:', this.employee.empId);

    this.http.post(`${environment.apiUrl}/api/v1/documents/upload`, formData, { 
      headers: headers,
      reportProgress: true,
      observe: 'events'
    })
    .subscribe({
      next: (event: any) => {
        if (event.type === HttpEventType.UploadProgress) {
          const percentDone = Math.round(100 * event.loaded / event.total);
          console.log(`File upload progress: ${percentDone}%`);
        } else if (event.type === HttpEventType.Response) {
          console.log('File uploaded successfully:', event.body);
          uploadNext(idx + 1);
        }
      },
      error: (error: HttpErrorResponse) => {
        console.error('Upload error details:', {
          status: error.status,
          statusText: error.statusText,
          error: error.error,
          url: error.url,
          headers: error.headers
        });
        
        this.isUploadingDocument = false;
        
        let errorMessage = 'Failed to upload document. ';
        
        if (error.status === 500) {
          errorMessage += 'Server error occurred. Please check if:';
          errorMessage += '\n- The employee ID exists in the database';
          errorMessage += '\n- The document type ID is valid';
          errorMessage += '\n- File size is within limits';
          
          // Log server error details if available
          if (error.error) {
            console.error('Server error response:', error.error);
            if (typeof error.error === 'string') {
              errorMessage += `\nServer message: ${error.error}`;
            } else if (error.error.message) {
              errorMessage += `\nServer message: ${error.error.message}`;
            }
          }
        } else if (error.status === 413) {
          errorMessage = 'File too large. Maximum file size exceeded.';
        } else if (error.status === 415) {
          errorMessage = 'Unsupported file type.';
        } else if (error.status === 400) {
          errorMessage = 'Bad request. Please check your input data.';
          if (error.error) {
            errorMessage += `\n${JSON.stringify(error.error)}`;
          }
        } else if (error.status === 0) {
          errorMessage = 'Network error: Could not connect to server.';
        }
        
        this.uploadErrorMessage = errorMessage;
      }
    });
  };

  uploadNext(0);
}
onDocumentTypeChange(value: string): void {
  this.uploadDocumentTypeId = value;
  console.log('Document type changed to:', value);
}
logDocumentTypeSelection(): void {
  console.log('Current uploadDocumentTypeId:', this.uploadDocumentTypeId);
  console.log('Document types:', this.documentTypes);
  
  if (this.uploadDocumentTypeId) {
    const selectedType = this.documentTypes.find(dt => dt.id === this.uploadDocumentTypeId);
    console.log('Selected type:', selectedType);
  }
}
// Add this to your component
private allowedFileExtensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png', 'gif', 'txt'];

validateFileType(file: File): boolean {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  return this.allowedFileExtensions.includes(extension);
}

viewDocument(document: EmployeeDocument): void {
  const currentUser = this.authService.currentUserValue;
  const userId = currentUser?.userId || currentUser?.empId || '';
  const roleHeader = currentUser?.roleName || '';

  // Create headers with required parameters
  const headers = new HttpHeaders()
    .set('X-User-ID', userId)
    .set('X-User-Role', roleHeader)
    .set('Accept', '*/*'); // Accept any response type

  this.isLoadingDocuments = true;
  
  this.http.get(`${this.documentApiUrl}/view/${document.documentId}`, { 
    headers: headers,
    responseType: 'blob',
    observe: 'response'
  }).subscribe({
    next: (response) => {
      this.isLoadingDocuments = false;
      
      // Create a blob from the response
      const blob = new Blob([response.body as BlobPart], { 
        type: response.headers.get('Content-Type') || 'application/octet-stream' 
      });
      
      // Create object URL and open in new tab
      const url = window.URL.createObjectURL(blob);
      const newWindow = window.open(url, '_blank');
      
      // Handle cases where popups might be blocked
      if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
        // Popup was blocked, offer download instead
        this.downloadFile(blob, document.fileName || document.documentName || 'document');
        alert('Popup was blocked. The document has been downloaded instead.');
      }
    },
    error: (error) => {
      this.isLoadingDocuments = false;
      console.error('Error viewing document:', error);
      alert('Failed to view document. Please try again.');
    }
  });
}

downloadDocument(document: EmployeeDocument): void {
  const currentUser = this.authService.currentUserValue;
  const userId = currentUser?.userId || currentUser?.empId || '';
  const roleHeader = currentUser?.roleName || '';

  // Create headers with required parameters
  const headers = new HttpHeaders()
    .set('X-User-ID', userId)
    .set('X-User-Role', roleHeader)
    .set('Accept', '*/*'); // Accept any response type

  this.isLoadingDocuments = true;
  
  this.http.get(`${this.documentApiUrl}/download/${document.documentId}`, { 
    headers: headers,
    responseType: 'blob',
    observe: 'response'
  }).subscribe({
    next: (response) => {
      this.isLoadingDocuments = false;
      
      // Create a blob from the response
      const blob = new Blob([response.body as BlobPart], { 
        type: response.headers.get('Content-Type') || 'application/octet-stream' 
      });
      
      // Download the file
      this.downloadFile(blob, document.fileName || document.documentName || 'document');
    },
    error: (error) => {
      this.isLoadingDocuments = false;
      console.error('Error downloading document:', error);
      alert('Failed to download document. Please try again.');
    }
  });
}

// Helper method to download files
private downloadFile(blob: Blob, filename: string): void {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  
  // Clean up
  setTimeout(() => {
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }, 100);
}

 deleteDocument(document: EmployeeDocument): void {
  const reason = prompt(`Please provide a reason for deleting "${document.documentName || document.fileName}":`);
  
  if (!reason) {
    alert('Deletion cancelled. Reason is required to delete a document.');
    return;
  }

  if (confirm(`Are you sure you want to delete "${document.documentName || document.fileName}"? This action cannot be undone.`)) {
    const currentUser = this.authService.currentUserValue;
    const userId = currentUser?.userId || currentUser?.empId || '';
    const roleHeader = currentUser?.roleName || '';

    // Create headers with required parameters
    const headers = new HttpHeaders()
      .set('X-User-ID', userId)
      .set('X-User-Role', roleHeader)
      .set('Content-Type', 'application/json');

    // Create request body with reason
    const requestBody = {
      documentId: document.documentId,
      reason: reason
    };

    // Use request method instead of delete to include body
    this.http.request('DELETE', `${this.documentApiUrl}/delete`, {
      headers: headers,
      body: requestBody
    }).subscribe({
      next: (response: any) => {
        // Handle successful deletion (including 200 status)
        if (response && (response.status === 200 || response.success === true || 
            response.message?.toLowerCase().includes('success'))) {
          this.employeeDocuments = this.employeeDocuments.filter(d => d.documentId !== document.documentId);
          alert('Document deleted successfully');
          
          // Reset pagination if needed
          if (this.employeeDocuments.length <= (this.currentPage - 1) * this.pageSize) {
            this.previousPage();
          }
        } else {
          // Handle cases where response indicates failure despite 200 status
          console.error('Unexpected response format:', response);
          alert('Document deletion completed but with unexpected response format');
        }
      },
      error: (error) => {
        console.error('Error deleting document:', error);
        this.handleDeleteError(error);
      }
    });
  }
}
private handleDeleteError(error: any): void {
  console.error('Delete error details:', error);
  
  if (error.status === 200) {
    // This might be a successful response that's being treated as an error
    // due to incorrect response handling
    alert('Document deleted successfully (server returned 200)');
    return;
  } else if (error.status === 400) {
    alert('Invalid request. Please check if the document exists and you have proper permissions.');
  } else if (error.status === 403) {
    alert('Permission denied: You do not have rights to delete this document');
  } else if (error.status === 404) {
    alert('Document not found or already deleted');
  } else if (error.status === 422) {
    alert('Validation error: ' + (error.error?.message || 'Invalid input data'));
  } else if (error.status === 0) {
    alert('Network error: Could not connect to server.');
  } else {
    alert('Failed to delete document. Please try again. Error: ' + (error.error?.message || error.message));
  }
}
  private handleMissingIdError(): void {
    this.isLoading = false;
    this.errorMessage = 'Employee ID is missing from URL';
    setTimeout(() => this.router.navigate(['/employees']), 3000);
  }

  checkPermissions(): void {
    this.currentUser = this.authService.getCurrentUser();
    this.currentUserEmpCode = this.currentUser?.empId || '';

    // Check if user is viewing their own profile
    const isViewingOwnProfile = this.isViewingOwnProfile();

    // Admin permissions
    const isAdmin = this.authService.isAdmin();
    const isCTO = this.authService.isCTO();

    // Permission flags
    this.canEditEmployee = isAdmin || isCTO ||
      (this.authService.isEmployee() && isViewingOwnProfile &&
        this.authService.hasPermission('EMP_EDIT_OWN'));

    this.canViewSensitiveInfo = this.authService.hasPermission('EMP_VIEW_SENSITIVE') ||
      isAdmin ||
      isCTO;
  }

  private loadShifts(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<any[]>(`${environment.apiUrl}/api/v1/shifts`)
        .pipe(
          catchError(error => {
            console.error('Error loading shifts:', error);
            reject(error);
            return of([]);
          })
        )
        .subscribe({
          next: (shifts) => {
            this.shifts = shifts || [];
            resolve();
          },
          error: (error) => {
            reject(error);
          }
        });
    });
  }

  isViewingOwnProfile(): boolean {
    if (!this.employee) return false;
    return this.currentUserEmpCode === this.employee.empCode;
  }

  private async loadPositions(): Promise<void> {
    try {
      const response = await this.http.get<Position[]>(this.positionApiUrl).toPromise();
      this.positions = response || [];
      this.filteredPositions = [...this.positions];
    } catch (error) {
      console.error('Error loading positions:', error);
      this.positions = [];
      this.filteredPositions = [];
    }
  }

  private async loadReferenceData(): Promise<void> {
    try {
      // Load all reference data in parallel for better performance
      const [
        deptsResponse,
        positionsResponse,
        branchesResponse,
        orgsResponse,
        gradesResponse,
        shiftsResponse
      ] = await Promise.all([
        this.http.get<{ data: Department[] }>(this.deptApiUrl).toPromise(),
        this.http.get<Position[]>(this.positionApiUrl).toPromise(),
        this.http.get<Branch[]>(this.branchApiUrl).toPromise(),
        this.http.get<Organization[]>(this.orgApiUrl).toPromise(),
        this.http.get<Grade[]>(this.gradeApiUrl).toPromise(),
        this.http.get<any[]>(this.shiftApiUrl).toPromise()
      ]);

      // Assign the responses to component properties
      this.departments = deptsResponse?.data || [];
      this.positions = positionsResponse || [];
      this.filteredPositions = [...this.positions];
      this.branches = branchesResponse || [];
      this.organizations = orgsResponse || [];
      this.grades = gradesResponse || [];
      this.shifts = shiftsResponse || [];

      // Set default organization if available
      if (this.organizations.length > 0) {
        this.selectedOrgId = this.organizations[0].orgId;
      }

      // Log successful loading (for debugging)
      console.log('Reference data loaded successfully:', {
        departments: this.departments.length,
        positions: this.positions.length,
        branches: this.branches.length,
        organizations: this.organizations.length,
        grades: this.grades.length
      });
    } catch (error) {
      console.error('Error loading reference data:', error);

      // Initialize empty arrays to prevent runtime errors
      this.departments = [];
      this.positions = [];
      this.filteredPositions = [];
      this.branches = [];
      this.organizations = [];
      this.grades = [];

      throw error;
    }
  }



  private transformResponse(response: any): Employee {
    if (!response) {
      return null;
    }

    const emp = response.employee;
    const primaryContact = Array.isArray(response.contacts)
      ? response.contacts.find((c: any) => c.isPrimary) || response.contacts[0] || {}
      : {};
    const primaryAddress = Array.isArray(response.addresses)
      ? response.addresses.find((a: any) => a.isCurrent) || response.addresses[0] || {}
      : {};
    const primaryBank = Array.isArray(response.bankDetails)
      ? response.bankDetails[0] || {}
      : {};

    const primaryQualification = response.qualifications?.length > 0
      ? response.qualifications[0]
      : { qualificationType:'', institutionName: '', degreeName: '', specialization: '', yearOfCompletion: 0 };

    const additionalEducations = response.qualifications?.length > 1
      ? response.qualifications.slice(1)
      : [];

    let departmentName = '';
    if (emp.deptId && Array.isArray(this.departments)) {
      const dept = this.departments.find(d => d.dept_id === emp.deptId);
      departmentName = dept?.dept_name || emp.department || '';
    } else {
      departmentName = emp.department || '';
    }

    let positionName = '';
    if (emp.positionId && Array.isArray(this.positions)) {
      const position = this.positions.find(p => p.positionId === emp.positionId);
      positionName = position?.positionName || emp.positionName || '';
    } else {
      positionName = emp.positionName || '';
    }

    let locationName = '';
    if (emp.branchId && Array.isArray(this.branches)) {
      const branch = this.branches.find(b => b.branchId === emp.branchId);
      locationName = branch?.branchName || emp.location || '';
    } else {
      locationName = emp.location || '';
    }

    let orgName = '';
    if (emp.orgId && Array.isArray(this.organizations)) {
      const org = this.organizations.find(o => o.orgId === emp.orgId);
      orgName = org?.orgName || '';
    }

    // Get shift information
    let shiftName = '';
    let shiftStartTime = '';
    let shiftEndTime = '';
    if (response.shift) {
      shiftName = response.shift.shiftName || '';
      shiftStartTime = response.shift.startTime || '';
      shiftEndTime = response.shift.endTime || '';
    } else if (emp.shiftId && Array.isArray(this.shifts)) {
      const shift = this.shifts.find(s => s.shiftId === emp.shiftId);
      if (shift) {
        shiftName = shift.shiftName || '';
        shiftStartTime = shift.startTime || '';
        shiftEndTime = shift.endTime || '';
      }
    }

    const employee: Employee = {
      empId: emp.empId || '',
      empCode: emp.empCode || '',
      firstName: emp.firstName || '',
      middleName: emp.middleName,
      lastName: emp.lastName || '',
      dateOfBirth: emp.dateOfBirth || '',
      gender: emp.gender || '',
      maritalStatus: emp.maritalStatus || 'Unknown',
      nationality: emp.nationality || '',
      cidNumber: emp.cidNumber || '',
      orgId: emp.orgId,
      orgName: orgName,
      hireDate: emp.hireDate || '',
      employmentStatus: emp.employmentStatus || '',
      employmentType: emp.employmentType || '',
      email: primaryContact.email || emp.email || '',
      department: departmentName,
      location: locationName,
      positionName: positionName,
      positionId: emp.positionId,
      deptId: emp.deptId,
      branchId: emp.branchId,
      shiftId: emp.shiftId,
      shiftName: shiftName,
      shiftStartTime: shiftStartTime,
      shiftEndTime: shiftEndTime,
      gradeId: emp.gradeId,
      basicSalary: emp.basicSalary,
      maxSalary: emp.maxSalary,
      address: primaryAddress,
      bankDetail: primaryBank,
      qualification: primaryQualification,
      additionalEducations: additionalEducations,
      contact: primaryContact,
        profileImage: emp.profileImage ? 
      `${this.apiUrl}/${emp.empId}/viewProfileImage?t=${Date.now()}` : 
      null
    };

    if (emp.gradeId && (!emp.gradeName || !emp.basicSalary)) {
      this.loadGradeDetails(emp.gradeId).then(grade => {
        if (grade) {
          employee.gradeName = grade.gradeName;
          employee.gradeCode = grade.gradeCode;
          employee.basicSalary = grade.minSalary;
          employee.maxSalary = grade.maxSalary;
        }
      });
    }

    return employee;
  }

  

  private async loadGradeDetails(gradeId: string): Promise<Grade | null> {
    if (!gradeId) return null;
    return this.grades.find(g => g.gradeId === gradeId) || null;
  }

  onFileSelected(event: any): void {
  const file = event.target.files[0];
  if (file) {
    // Validate file type
    if (!file.type.match(/image\/(jpeg|jpg|png|gif)/)) {
      this.errorMessage = 'Only JPEG, PNG, and GIF images are allowed';
      return;
    }

    // Validate file size (2MB max)
    if (file.size > 2 * 1024 * 1024) {
      this.errorMessage = 'File size must be less than 2MB';
      return;
    }

    this.selectedFile = file;
    this.errorMessage = '';

    // Create preview
    const reader = new FileReader();
    reader.onload = (e) => {
      this.profileImageUrl = this.sanitizer.bypassSecurityTrustUrl(e.target?.result as string) as string;
    };
    reader.readAsDataURL(file);
  }
}
// Add this method to your component class
onImageError(event: any): void {
  console.log('Image failed to load, using placeholder');
  event.target.style.display = 'none';
  // You could also set a placeholder image here
  this.profileImageUrl = null;
}
uploadPhoto(): void {
  if (!this.selectedFile || !this.employee) {
    this.errorMessage = 'Please select a file first';
    return;
  }

  if (!this.canEditEmployee) {
    this.errorMessage = 'You do not have permission to upload photos';
    return;
  }

  this.isUploading = true;
  this.errorMessage = '';

  const formData = new FormData();
  formData.append('file', this.selectedFile);
  formData.append('empId', this.employee.empId);

  const headers = new HttpHeaders({
    'Authorization': `Bearer ${this.authService.getToken()}`
  });

  this.http.post(`${this.apiUrl}/${this.employee.empId}/upload-profile-image`, 
    formData, 
    { 
      headers,
      observe: 'response'
    }
  ).subscribe({
    next: (response: any) => {
      this.isUploading = false;
      
      // Check if the operation was successful regardless of status code
      // Some APIs return 201 for created, 200 for updated, etc.
      if (response.status >= 200 && response.status < 300) {
        // Show success message
        alert('Profile image uploaded successfully!');
        
        // Refresh the profile image with cache busting
        if (this.employee) {
          this.profileImageUrl = `${this.apiUrl}/${this.employee.empId}/viewProfileImage?t=${Date.now()}`;
        }
        this.selectedFile = null;
        
        // Clear the file input
        const fileInput = document.getElementById('profileUpload') as HTMLInputElement;
        if (fileInput) {
          fileInput.value = '';
        }
      } else {
        // Handle non-success status codes but check if the operation was actually successful
        // Some APIs might return a success message with a different status code
        const responseBody = response.body;
        if (responseBody && (responseBody.success === true || responseBody.message?.toLowerCase().includes('success'))) {
          // Operation was successful despite non-200 status
          alert('Profile image uploaded successfully!');
          
          if (this.employee) {
            this.profileImageUrl = `${this.apiUrl}/${this.employee.empId}/viewProfileImage?t=${Date.now()}`;
          }
          this.selectedFile = null;
          
          const fileInput = document.getElementById('profileUpload') as HTMLInputElement;
          if (fileInput) {
            fileInput.value = '';
          }
        } else {
          this.errorMessage = 'Upload completed but server returned unexpected status: ' + response.status;
        }
      }
    },
    error: (error: HttpErrorResponse) => {
      this.isUploading = false;
      console.error('Upload error details:', error);
      
      // Check if this is actually a success case with an error in the response format
      if (error.status === 200 || error.status === 201) {
        // Sometimes servers return 200/201 but with error content-type
        alert('Profile image uploaded successfully!');
        
        if (this.employee) {
          this.profileImageUrl = `${this.apiUrl}/${this.employee.empId}/viewProfileImage?t=${Date.now()}`;
        }
        this.selectedFile = null;
        
        const fileInput = document.getElementById('profileUpload') as HTMLInputElement;
        if (fileInput) {
          fileInput.value = '';
        }
        return;
      }
      
      // More specific error handling for actual errors
      if (error.status === 400) {
        this.errorMessage = error.error?.message || 'Invalid file format or size';
      } else if (error.status === 413) {
        this.errorMessage = 'File too large. Please select an image under 2MB.';
      } else if (error.status === 415) {
        this.errorMessage = 'Unsupported file type. Please use JPEG, PNG, or GIF.';
      } else {
        this.errorMessage = 'Failed to upload image. Please try again.';
      }
    }
  });
}
private loadProfileImage(empId: string): void {
  if (!empId) return;

  // Add timestamp to avoid caching
  const timestamp = Date.now();
  const imageUrl = `${this.apiUrl}/${empId}/viewProfileImage?t=${timestamp}`;

  // Create a test image to check if it exists
  const testImage = new Image();
  testImage.onload = () => {
    // Image exists and loaded successfully
    this.profileImageUrl = imageUrl;
  };
  testImage.onerror = () => {
    // Image doesn't exist or failed to load
    console.log('Profile image not found, using placeholder');
    this.profileImageUrl = null;
  };
  testImage.src = imageUrl;
}

  formatDate(date: string | null | undefined): string {
    if (!date) return 'N/A';
    return this.datePipe.transform(date, 'mediumDate') || 'N/A';
  }

  getStatusBadgeClass(status: string | undefined): string {
    if (!status) return 'bg-secondary';
    switch (status.toLowerCase()) {
      case 'active': return 'bg-success';
      case 'inactive': return 'bg-danger';
      case 'on leave': return 'bg-warning';
      default: return 'bg-secondary';
    }
  }


  exportToPDF(): void {
    if (!this.employee) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 15;

    // Add title
    doc.setFontSize(18);
    doc.setTextColor(40);
    doc.text('Employee Details', pageWidth / 2, 20, { align: 'center' });

    // Add employee name and code
    doc.setFontSize(14);
    doc.text(`Name: ${this.employee.firstName} ${this.employee.lastName}`, margin, 35);
    doc.text(`Employee Code: ${this.employee.empCode}`, margin, 45);

    // Add department and position
    doc.text(`Department: ${this.employee.department || 'N/A'}`, margin, 55);
    doc.text(`Position: ${this.employee.positionName || 'N/A'}`, margin, 65);

    // Add employment status
    doc.text(`Employment Status: ${this.employee.employmentStatus || 'N/A'}`, margin, 75);

    // Add horizontal line
    doc.setDrawColor(200);
    doc.line(margin, 80, pageWidth - margin, 80);

    let yPosition = 90;

    // Personal Information Section
    doc.setFontSize(14);
    doc.setTextColor(40);
    doc.text('Personal Information', margin, yPosition);
    yPosition += 10;

    const personalData = [
      ['Date of Birth', this.formatDate(this.employee.dateOfBirth)],
      ['Gender', this.employee.gender || 'N/A'],
      ['Marital Status', this.employee.maritalStatus || 'N/A'],
      ['Nationality', this.employee.nationality || 'N/A'],
      ['CID Number', this.employee.cidNumber || 'N/A']
    ];

    autoTable(doc, {
      startY: yPosition,
      head: [['Field', 'Value']],
      body: personalData,
      margin: { left: margin, right: margin },
      styles: { fontSize: 10 },
      headStyles: { fillColor: [41, 128, 185], textColor: 255 }
    });

    yPosition = (doc as any).lastAutoTable.finalY + 10;

    // Contact Information Section
    doc.setFontSize(14);
    doc.text('Contact Information', margin, yPosition);
    yPosition += 10;

    const contactData = [
      ['Email', this.employee.contact?.email || 'N/A'],
      ['Primary Phone', this.employee.contact?.phonePrimary || 'N/A'],
      ['Secondary Phone', this.employee.contact?.phoneSecondary || 'N/A']
    ];

    autoTable(doc, {
      startY: yPosition,
      head: [['Field', 'Value']],
      body: contactData,
      margin: { left: margin, right: margin },
      styles: { fontSize: 10 },
      headStyles: { fillColor: [41, 128, 185], textColor: 255 }
    });

    yPosition = (doc as any).lastAutoTable.finalY + 10;

    // Address Information Section
    if (this.employee.address) {
      doc.setFontSize(14);
      doc.text('Address Information', margin, yPosition);
      yPosition += 10;

      const addressData = [
        ['Address Type', this.employee.address.addressType || 'N/A'],
        ['Address Line 1', this.employee.address.addressLine1 || 'N/A'],
        ['Address Line 2', this.employee.address.addressLine2 || 'N/A'],
        ['Thromde/Dzongkhag', this.employee.address.thromde || this.employee.address.dzongkhag || 'N/A'],
        ['Country', this.employee.address.country || 'N/A']
      ];

      autoTable(doc, {
        startY: yPosition,
        head: [['Field', 'Value']],
        body: addressData,
        margin: { left: margin, right: margin },
        styles: { fontSize: 10 },
        headStyles: { fillColor: [41, 128, 185], textColor: 255 }
      });

      yPosition = (doc as any).lastAutoTable.finalY + 10;
    }

    // Bank Information Section
    if (this.employee.bankDetail) {
      doc.setFontSize(14);
      doc.text('Bank Information', margin, yPosition);
      yPosition += 10;

      const bankData = [
        ['Bank Name', this.employee.bankDetail.bankName || 'N/A'],
        ['Branch Name', this.employee.bankDetail.branchName || 'N/A'],
        ['Account Number', this.employee.bankDetail.accountNumber || 'N/A'],
        ['Account Type', this.employee.bankDetail.accountType || 'N/A']
      ];

      autoTable(doc, {
        startY: yPosition,
        head: [['Field', 'Value']],
        body: bankData,
        margin: { left: margin, right: margin },
        styles: { fontSize: 10 },
        headStyles: { fillColor: [41, 128, 185], textColor: 255 }
      });
    }

    // Add footer
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(10);
      doc.setTextColor(150);
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, doc.internal.pageSize.getHeight() - 10, { align: 'right' });
      doc.text('Generated by ERP System', margin, doc.internal.pageSize.getHeight() - 10);
    }

    // Save the PDF
    doc.save(`Employee_${this.employee.empCode}_Details.pdf`);
  }

  editEmployee(): void {
    if (!this.employee?.empId) {
      return;
    }
    this.router.navigate(['/add-emp', this.employee.empId]);
  }

}

