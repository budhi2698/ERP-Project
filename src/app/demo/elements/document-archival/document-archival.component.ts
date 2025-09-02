import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { environment } from 'src/environments/environment';
import { AuthService } from 'src/app/core/services/auth.service';

export interface DocumentItem {
  id: string;
  documentCode: string;
  userInputFileName: string;
  createdAt: string;
  createdBy: string;
  createdByEmpId: string;
  createdName: string;
  deptId: string;
  createdDeptName: string;
  updatedAt: string | null;
  updatedBy: string | null;
  updatedName: string;
  visibleOnlyToMe: boolean;
}

export interface Department {
  dept_id: string;
  dept_name: string;
  dept_code: string;
  org_name: string;
  branch_name: string;
  budget_allocation: number;
  sub_departments_count: number;
  documentCount?: number;
  isActive?: boolean;
  manager_emp_id?: string;
}

export interface DepartmentResponse {
  success: boolean;
  message: string;
  data: Department[];
}

export interface UserProfile {
  empId: string;
  roleName: string;
  deptId: string;
  userName: string;
  email: string;
  deptName?: string;
  managedDepartmentId?: string;
}

@Component({
  selector: 'app-document-archival',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './document-archival.component.html',
  styleUrls: ['./document-archival.component.scss']
})
export class DocumentArchivalComponent implements OnInit {

  // Data properties
  documents: DocumentItem[] = [];
  filteredDocuments: DocumentItem[] = [];
  departments: Department[] = [];
  allDocuments: DocumentItem[] = [];

  // User and role properties
  userProfile: UserProfile | null = null;
  isAdmin = false;
  isHR = false;
  isManager = false;
  isEmployee = false;
  userDepartmentId = '';
  userDepartment: Department | null = null;
  managedDepartment: Department | null = null;

  // Department selection
  selectedDepartment: Department | null = null;
  showDepartmentFolders = true;

  // FIXED: Admin department selection for upload
  selectedUploadDepartment: Department | null = null;
  availableUploadDepartments: Department[] = [];

  // Filter properties
  searchQuery = '';
  selectedFileType = '';
  selectedYear = new Date().getFullYear();
  years: number[] = [];
  // NEW: Add department search property
  departmentSearchQuery = '';

  // NEW: Add filtered departments array
  filteredDepartments: Department[] = [];
  // Pagination properties
  currentPage = 1;
  pageSize = 10;
  totalPages = 0;
  pagedDocuments: DocumentItem[] = [];
  // Modal properties
  showUploadModal = false;
  showViewModal = false;
  selectedDocument: DocumentItem | null = null;

  // Upload properties
  fileName = '';
  selectedFile: File | null = null;
  visibleOnlyToMe = false;

  // View properties
  safeUrl: SafeResourceUrl | null = null;

  // Loading state
  isLoading = false;
  isDepartmentLoading = false;
  downloadingDocs: Set<string> = new Set();

  // Iframe state tracking
  iframeLoaded = false;
  iframeError = false;

  constructor(
    private router: Router,
    private http: HttpClient,
    private authService: AuthService,
    private sanitizer: DomSanitizer
  ) { }

  ngOnInit(): void {
    this.generateYearOptions();
    this.loadUserProfile();
    this.originalCloseViewModal = this.closeViewModal.bind(this);
  }

  // Load user profile and set role-based permissions
  loadUserProfile(): void {
    this.isLoading = true;
    console.log('Loading user profile...');
    this.getUserInfoFromAuthService();
    this.initializeUserInterface();
  }

  // Get user info from auth service
  private getUserInfoFromAuthService(): void {
    const currentUser = this.authService.getCurrentUser();
    console.log('Current user from auth service:', currentUser);

    if (currentUser) {
      this.userProfile = {
        empId: currentUser.empId || currentUser.userId || '',
        roleName: currentUser.roleName || 'employee',
        deptId: currentUser.deptId || currentUser.deptID || '',
        userName: currentUser.username || '',
        email: currentUser.email || '',
      };
      this.setUserRolePermissions();
      console.log('User profile created:', this.userProfile);
    } else {
      console.error('No current user found in auth service');
      this.router.navigate(['/login']);
    }
  }

  // FIXED: Role permission setting with proper admin logic
  private setUserRolePermissions(): void {
    if (!this.userProfile) return;

    // Get role information from auth service
    this.isAdmin = this.authService.isAdmin();
    this.isHR = this.authService.isHR();
    this.isManager = this.authService.isManager();
    this.isEmployee = this.authService.isEmployee();

    // Ensure at least one role is set - check roleName from profile as fallback
    if (!this.isAdmin && !this.isHR && !this.isManager && !this.isEmployee) {
      const roleName = this.userProfile.roleName?.toLowerCase() || '';
      if (roleName.includes('admin')) {
        this.isAdmin = true;
      } else if (roleName.includes('hr') || roleName.includes('human')) {
        this.isHR = true;
      } else if (roleName.includes('manager')) {
        this.isManager = true;
      } else {
        this.isEmployee = true; // Default to employee
      }
    }

    // FIXED: Set department ID based on role - Admin should NOT have userDepartmentId
    if (this.isAdmin || this.isHR) {
      // Admin/HR don't have a specific department - they manage all
      this.userDepartmentId = '';
    } else if (this.isManager) {
      this.userProfile.managedDepartmentId = this.authService.getManagerDepartmentId() || this.userProfile.deptId;
      this.userDepartmentId = this.userProfile.managedDepartmentId;
    } else {
      // For employees, use deptId from userProfile
      this.userDepartmentId = this.userProfile.deptId || '';
    }

    console.log('Role permissions set:', {
      roleName: this.userProfile.roleName,
      isAdmin: this.isAdmin,
      isHR: this.isHR,
      isManager: this.isManager,
      isEmployee: this.isEmployee,
      userDepartmentId: this.userDepartmentId,
      profileDeptId: this.userProfile.deptId,
      managedDepartmentId: this.userProfile.managedDepartmentId
    });
  }

  // FIXED: Initialize user interface based on role
  private initializeUserInterface(): void {
    console.log('Initializing user interface for role:', this.userProfile?.roleName);
    console.log('UserDepartmentId:', this.userDepartmentId);

    if (this.hasAdminAccess()) {
      console.log('Admin/HR detected, loading all departments');
      this.loadDepartments();
    } else if (this.isManager) {
      const deptId = this.userDepartmentId || this.userProfile?.deptId;
      if (deptId) {
        console.log('Manager detected, initializing interface for managed dept:', deptId);
        this.userDepartmentId = deptId;
        this.initializeManagerInterface();
      } else {
        console.error('Manager has no department ID, falling back to admin view');
        this.loadDepartments();
      }
    } else if (this.isEmployee) {
      const deptId = this.userProfile?.deptId;
      if (deptId) {
        console.log('Employee detected, initializing interface for dept:', deptId);
        this.userDepartmentId = deptId;
        this.initializeEmployeeInterface();
      } else {
        console.warn('Employee has no department assigned, showing personal documents');
        this.initializeEmployeeWithoutDepartment();
      }
    } else {
      console.error('Unknown user role configuration');
      this.isLoading = false;
      alert('Unable to determine user permissions. Please contact administrator.');
    }
  }

  // FIXED: Employee interface initialization
  private initializeEmployeeInterface(): void {
    console.log('Initializing employee interface with deptId:', this.userDepartmentId);

    // Set the interface state first
    this.showDepartmentFolders = false;
    this.isLoading = true;
    this.isDepartmentLoading = false; // Don't show department loading for employees

    // Load department details for display purposes first
    this.loadDepartmentDetails(this.userDepartmentId).then((dept) => {
      if (dept) {
        this.userDepartment = dept;
        this.selectedDepartment = dept;
        this.departments = [dept];

        if (this.userProfile) {
          this.userProfile.deptName = dept.dept_name;
        }

        console.log('Employee department loaded:', dept);

        // FIXED: Load documents after department is properly set
        this.loadEmployeeDocuments();
      } else {
        console.log('Department not found, creating fallback and loading documents');
        this.createFallbackEmployeeDepartment();
        this.loadEmployeeDocuments();
      }
    }).catch((error) => {
      console.error('Failed to load employee department details:', error);
      this.createFallbackEmployeeDepartment();
      this.loadEmployeeDocuments();
    });
  }
  // FIXED: Direct employee document loading method
  private loadEmployeeDocumentsDirect(): void {
    console.log('Loading employee documents directly');

    this.isDepartmentLoading = true;

    // Use the getAllDocument endpoint and filter for employee
    const url = `${environment.documentUploadUrl}/api/archive/getAllDocument`;
    const headers = this.getHeaders();

    console.log('Loading all documents and filtering for employee:', this.userProfile?.empId);

    this.http.get<any>(url, { headers }).subscribe({
      next: (response) => {
        console.log('All documents response for employee filtering:', response);

        let documents = [];
        if (response && response.data && Array.isArray(response.data)) {
          documents = response.data;
        } else if (Array.isArray(response)) {
          documents = response;
        }

        console.log('Total documents found:', documents.length);

        // FIXED: Filter documents based on employee access rules
        this.documents = documents.filter((doc: DocumentItem) => {
          const isInUserDept = doc.deptId === this.userDepartmentId;
          const isOwnDocument = doc.createdByEmpId === this.userProfile?.empId;
          const isPublicDoc = !doc.visibleOnlyToMe;

          // Employee can see:
          // 1. Their own documents (both private and public) in any department
          // 2. Public documents in their department
          const canAccess = isOwnDocument || (isInUserDept && isPublicDoc);

          if (canAccess) {
            console.log(`Employee can access doc: ${doc.userInputFileName}`, {
              isOwnDoc: isOwnDocument,
              isInDept: isInUserDept,
              isPublic: isPublicDoc
            });
          }

          return canAccess;
        });

        console.log('Filtered documents for employee:', this.documents.length);

        // Sort by creation date (newest first)
        this.documents.sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        this.applyFilters();
        this.isLoading = false;
        this.isDepartmentLoading = false;

        console.log('Employee interface initialized successfully with', this.filteredDocuments.length, 'documents');
      },
      error: (error) => {
        console.error('Error loading employee documents:', error);
        this.documents = [];
        this.filteredDocuments = [];
        this.isLoading = false;
        this.isDepartmentLoading = false;

        if (error.status !== 404) {
          alert('Failed to load your documents. Please contact support.');
        }
      }
    });
  }

  // FIXED: Manager interface initialization
  private initializeManagerInterface(): void {
    console.log('Initializing manager interface with managed deptId:', this.userDepartmentId);

    this.loadDepartmentDetails(this.userDepartmentId).then((dept) => {
      if (dept) {
        this.managedDepartment = dept;
        this.userDepartment = dept;
        this.selectedDepartment = dept;
        this.departments = [dept];
        this.showDepartmentFolders = false;

        if (this.userProfile) {
          this.userProfile.deptName = dept.dept_name;
        }

        console.log('Manager department loaded:', dept);
        // FIXED: Load documents after department is set
        this.loadManagerDocuments();
      } else {
        console.error('Manager department not found, loading all departments as fallback');
        this.loadDepartments();
      }
    }).catch((error) => {
      console.error('Failed to load manager department details:', error);
      this.loadDepartments();
    });
  }
  private loadManagerDocuments(): void {
    console.log('Loading manager documents for dept:', this.userDepartmentId);

    this.isDepartmentLoading = true;

    // Use the getAllDocument endpoint and filter for manager
    const url = `${environment.documentUploadUrl}/api/archive/getAllDocument`;
    const headers = this.getHeaders();

    console.log('Loading all documents and filtering for manager:', this.userProfile?.empId);

    this.http.get<any>(url, { headers }).subscribe({
      next: (response) => {
        console.log('All documents response for manager filtering:', response);

        let documents = [];
        if (response && response.data && Array.isArray(response.data)) {
          documents = response.data;
        } else if (Array.isArray(response)) {
          documents = response;
        }

        console.log('Total documents found:', documents.length);

        // FIXED: Filter documents based on manager access rules
        // Manager can see all documents in their department
        this.documents = documents.filter((doc: DocumentItem) => {
          const isInManagedDept = doc.deptId === this.userDepartmentId;

          if (isInManagedDept) {
            console.log(`Manager can access doc: ${doc.userInputFileName}`, {
              deptMatch: isInManagedDept,
              docDeptId: doc.deptId,
              managerDeptId: this.userDepartmentId
            });
          }

          return isInManagedDept;
        });

        console.log('Filtered documents for manager:', this.documents.length);

        // Sort by creation date (newest first)
        this.documents.sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        this.applyFilters();
        this.isLoading = false;
        this.isDepartmentLoading = false;

        console.log('Manager interface initialized successfully with', this.filteredDocuments.length, 'documents');
      },
      error: (error) => {
        console.error('Error loading manager documents:', error);
        this.documents = [];
        this.filteredDocuments = [];
        this.isLoading = false;
        this.isDepartmentLoading = false;

        if (error.status !== 404) {
          alert('Failed to load department documents. Please contact support.');
        }
      }
    });
  }
  // Initialize employee interface directly
  private initializeEmployeeWithoutDepartment(): void {
    console.log('Initializing employee interface without department assignment');

    // Load employee's own documents directly using empId
    this.loadEmployeeDocuments();

    // Create a generic department placeholder
    this.userDepartment = {
      dept_id: 'user-documents',
      dept_name: 'My Documents',
      dept_code: 'USER',
      org_name: '',
      branch_name: '',
      budget_allocation: 0,
      sub_departments_count: 0,
      documentCount: 0,
      isActive: true
    };

    this.selectedDepartment = this.userDepartment;
    this.departments = [this.userDepartment];
    this.showDepartmentFolders = false;

    console.log('Employee interface initialized without department assignment');
  }

  // FIXED: Load employee documents method
  private loadEmployeeDocuments(): void {
    console.log('Loading employee documents for dept:', this.userDepartmentId);

    this.isDepartmentLoading = true;

    // Use the getAllDocument endpoint and filter for employee
    const url = `${environment.documentUploadUrl}/api/archive/getAllDocument`;
    const headers = this.getHeaders();

    console.log('Loading all documents and filtering for employee:', this.userProfile?.empId);

    this.http.get<any>(url, { headers }).subscribe({
      next: (response) => {
        console.log('All documents response for employee filtering:', response);

        let documents = [];
        if (response && response.data && Array.isArray(response.data)) {
          documents = response.data;
        } else if (Array.isArray(response)) {
          documents = response;
        }

        console.log('Total documents found:', documents.length);

        // FIXED: Filter documents based on employee access rules
        this.documents = documents.filter((doc: DocumentItem) => {
          const isInUserDept = doc.deptId === this.userDepartmentId;
          const isOwnDocument = doc.createdByEmpId === this.userProfile?.empId;
          const isPublicDoc = !doc.visibleOnlyToMe;

          // Employee can see:
          // 1. Their own documents (both private and public) in any department
          // 2. Public documents in their department
          const canAccess = isOwnDocument || (isInUserDept && isPublicDoc);

          if (canAccess) {
            console.log(`Employee can access doc: ${doc.userInputFileName}`, {
              isOwnDoc: isOwnDocument,
              isInDept: isInUserDept,
              isPublic: isPublicDoc
            });
          }

          return canAccess;
        });

        console.log('Filtered documents for employee:', this.documents.length);

        // Sort by creation date (newest first)
        this.documents.sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        this.applyFilters();
        this.isLoading = false;
        this.isDepartmentLoading = false;

        console.log('Employee interface initialized successfully with', this.filteredDocuments.length, 'documents');
      },
      error: (error) => {
        console.error('Error loading employee documents:', error);
        this.documents = [];
        this.filteredDocuments = [];
        this.isLoading = false;
        this.isDepartmentLoading = false;

        if (error.status !== 404) {
          alert('Failed to load your documents. Please contact support.');
        }
      }
    });
  }

  private loadEmployeeDocumentsFallback(): void {
    if (!this.userDepartmentId) {
      console.log('No department ID available for fallback, showing empty state');
      this.documents = [];
      this.filteredDocuments = [];
      this.isLoading = false;
      this.isDepartmentLoading = false;
      return;
    }

    // FIXED: Use getAllDocument endpoint for employee fallback
    const url = `${environment.documentUploadUrl}/api/archive/getAllDocument`;
    const headers = this.getHeaders();

    console.log('Loading employee documents via getAllDocument fallback:', url);

    this.http.get<any>(url, { headers }).subscribe({
      next: (response) => {
        console.log('All documents response (fallback):', response);

        let documents = [];
        if (response && response.data && Array.isArray(response.data)) {
          documents = response.data;
        } else if (Array.isArray(response)) {
          documents = response;
        }

        // Filter to only show documents created by this employee in their department
        this.documents = documents.filter((doc: DocumentItem) =>
          doc.createdByEmpId === this.userProfile?.empId &&
          doc.deptId === this.userDepartmentId
        );

        console.log('Employee documents loaded via fallback:', this.documents.length);

        this.applyFilters();
        this.isLoading = false;
        this.isDepartmentLoading = false;
      },
      error: (error) => {
        console.error('Fallback also failed:', error);
        this.documents = [];
        this.filteredDocuments = [];
        this.isLoading = false;
        this.isDepartmentLoading = false;

        if (error.status !== 404) {
          alert('Failed to load your documents. Please contact support.');
        }
      }
    });
  }

  // Create fallback department for employee if API fails
  private createFallbackEmployeeDepartment(): void {
    this.userDepartment = {
      dept_id: this.userDepartmentId,
      dept_name: `Department ${this.userDepartmentId}`,
      dept_code: '',
      org_name: '',
      branch_name: '',
      budget_allocation: 0,
      sub_departments_count: 0,
      documentCount: 0,
      isActive: true
    };

    this.selectedDepartment = this.userDepartment;
    this.departments = [this.userDepartment];
    this.showDepartmentFolders = false;

    console.log('Fallback employee department created:', this.userDepartment);
    this.loadDocumentsByDepartment(this.userDepartmentId);
  }

  // Load specific department details
  private loadDepartmentDetails(deptId: string): Promise<Department | null> {
    return new Promise((resolve) => {
      const url = `${environment.apiUrl}/api/v1/departments`;
      const headers = this.getHeaders();

      this.http.get<DepartmentResponse>(url, { headers }).subscribe({
        next: (response) => {
          if (response && response.success && response.data && Array.isArray(response.data)) {
            const dept = response.data.find(d => d.dept_id === deptId);
            resolve(dept || null);
          } else {
            resolve(null);
          }
        },
        error: (error) => {
          console.error('Error loading department details:', error);
          resolve(null);
        }
      });
    });
  }

  // Check if user has admin-level access
  hasAdminAccess(): boolean {
    return this.isAdmin || this.isHR;
  }

  // FIXED: Department access check
  canAccessDepartment(deptId: string): boolean {
    if (this.hasAdminAccess()) {
      return true; // Admin/HR can access all departments
    }

    if (this.isManager) {
      return this.userDepartmentId === deptId; // Manager can access their managed department
    }

    if (this.isEmployee) {
      return this.userDepartmentId === deptId; // Employee can access their department
    }

    return false;
  }

  // ENHANCED: Better document view permission check
  canViewDocument(doc: DocumentItem): boolean {
    if (!doc) return false;

    console.log(`Checking view permissions for document ${doc.documentCode}:`, {
      userRole: this.userProfile?.roleName,
      userEmpId: this.userProfile?.empId,
      userDeptId: this.userDepartmentId,
      docDeptId: doc.deptId,
      docCreatedBy: doc.createdByEmpId,
      docPrivate: doc.visibleOnlyToMe
    });

    // Admin/HR can view all documents
    if (this.hasAdminAccess()) {
      console.log('Admin access granted');
      return true;
    }

    // CRITICAL FIX: Check if employee owns document BEFORE checking department access
    if (this.isEmployee && doc.createdByEmpId === this.userProfile?.empId) {
      console.log('Employee owns document - always allowed');
      return true;
    }

    // Check if document is in user's accessible department
    if (!this.canAccessDepartment(doc.deptId)) {
      console.log('Department access denied');
      return false;
    }

    if (this.isManager) {
      // Manager can view all documents in their department except private docs from others
      if (doc.deptId !== this.userDepartmentId) {
        console.log('Document not in manager\'s department');
        return false;
      }

      // Can view their own documents or public documents
      const canViewAsManager = !doc.visibleOnlyToMe || doc.createdByEmpId === this.userProfile?.empId;
      console.log('Manager can view:', canViewAsManager);
      return canViewAsManager;
    }

    if (this.isEmployee) {
      // For non-owned documents in employee's department
      if (doc.deptId !== this.userDepartmentId) {
        console.log('Document not in employee\'s department');
        return false;
      }

      // Can view public documents from others in same department
      const canViewAsEmployee = !doc.visibleOnlyToMe;
      console.log('Employee can view public doc:', canViewAsEmployee);
      return canViewAsEmployee;
    }

    console.log('No permissions matched, access denied');
    return false;
  }
  // Enhanced document download permission check
  canDownloadDocument(doc: DocumentItem): boolean {
    return this.canViewDocument(doc); // Same as view permissions
  }
  // FIXED: Upload permission check
  canUploadToDepartment(deptId: string): boolean {
    if (this.hasAdminAccess()) {
      return true; // Admin can upload to any department
    }

    if (this.isManager) {
      return this.userDepartmentId === deptId; // Manager can upload to their managed department
    }

    if (this.isEmployee) {
      // Employee can upload to their department OR if no specific department required
      return !deptId || this.userDepartmentId === deptId || deptId === 'user-documents';
    }

    return false;
  }

  // Helper method to determine if upload button should be shown
  canShowUploadButton(): boolean {
    // Admin/HR can always upload when departments are loaded
    if (this.hasAdminAccess()) {
      return this.departments.length > 0;
    }

    // Employee can always upload when they have interface initialized
    if (this.isEmployee) {
      return true;
    }

    // Manager can upload to their managed department
    if (this.isManager && this.managedDepartment) {
      return this.canUploadToDepartment(this.managedDepartment.dept_id);
    }

    return false;
  }

  // FIXED: Get the target department for upload
  getUploadTargetDepartment(): Department | null {
    // For admin, use selected upload department
    if (this.hasAdminAccess()) {
      return this.selectedUploadDepartment;
    }

    // For employees, use their department
    if (this.isEmployee) {
      if (this.userDepartment && this.canUploadToDepartment(this.userDepartment.dept_id)) {
        return this.userDepartment;
      }
      // Return a fallback department for employees without specific department
      return {
        dept_id: 'user-documents',
        dept_name: 'My Documents',
        dept_code: 'USER',
        org_name: '',
        branch_name: '',
        budget_allocation: 0,
        sub_departments_count: 0,
        documentCount: 0,
        isActive: true
      };
    }

    // For managers, use their managed department
    if (this.isManager && this.managedDepartment && this.canUploadToDepartment(this.managedDepartment.dept_id)) {
      return this.managedDepartment;
    }

    return null;
  }

  // Generate year options for filter
  generateYearOptions(): void {
    const currentYear = new Date().getFullYear();
    this.years = [];
    for (let year = currentYear; year >= currentYear - 5; year--) {
      this.years.push(year);
    }
  }

  // FIXED: Load departments and set upload departments for admin
  loadDepartments(): void {
    this.isLoading = true;
    const url = `${environment.apiUrl}/api/v1/departments`;
    const headers = this.getHeaders();

    console.log('Loading departments from:', url);

    this.http.get<DepartmentResponse>(url, { headers }).subscribe({
      next: (response) => {
        console.log('Departments API Response:', response);

        if (response && response.success && response.data && Array.isArray(response.data)) {
          let departments = response.data.map(dept => ({
            ...dept,
            documentCount: 0,
            isActive: false
          }));

          // For managers, filter to only their department
          if (this.isManager && this.userDepartmentId) {
            departments = departments.filter(dept => dept.dept_id === this.userDepartmentId);
          }

          this.departments = departments;

          // UPDATED: Initialize filtered departments only for admin/HR
          if (this.hasAdminAccess()) {
            this.filteredDepartments = [...departments];
          } else {
            // For non-admin users, filteredDepartments is not needed
            this.filteredDepartments = [];
          }

          // Set available upload departments for admin
          if (this.hasAdminAccess()) {
            this.availableUploadDepartments = [...departments];
            // Set default selected upload department to first one
            if (this.availableUploadDepartments.length > 0 && !this.selectedUploadDepartment) {
              this.selectedUploadDepartment = this.availableUploadDepartments[0];
            }
          }

          this.updateUserProfileWithDepartmentName();
          this.loadDocumentCountsForDepartments();
        } else {
          console.warn('Unexpected departments response format:', response);
          this.departments = [];
          this.filteredDepartments = [];
          this.isLoading = false;
        }
      },
      error: (error) => {
        console.error('Error loading departments:', error);
        this.isLoading = false;
        alert('Failed to load departments: ' + (error.error?.message || 'Please try again'));
        this.departments = [];
        this.filteredDepartments = [];
      }
    });
  }

  // NEW: Add department search method
  searchDepartments(): void {
    // Only perform search for admin users
    if (!this.hasAdminAccess()) {
      return;
    }

    if (!this.departmentSearchQuery.trim()) {
      // If search is empty, show all departments
      this.filteredDepartments = [...this.departments];
    } else {
      const query = this.departmentSearchQuery.toLowerCase();
      this.filteredDepartments = this.departments.filter(dept => {
        const deptName = (dept.dept_name || '').toLowerCase();
        const deptCode = (dept.dept_code || '').toLowerCase();
        const branchName = (dept.branch_name || '').toLowerCase();
        const orgName = (dept.org_name || '').toLowerCase();

        return deptName.includes(query) ||
          deptCode.includes(query) ||
          branchName.includes(query) ||
          orgName.includes(query);
      });
    }

    console.log(`Department search for "${this.departmentSearchQuery}" returned ${this.filteredDepartments.length} results`);
  }

  // UPDATED: Department text highlighting - only for admin/HR
  highlightDepartmentText(text: string): string {
    if (!this.hasAdminAccess() || !this.departmentSearchQuery.trim() || !text) return text;

    const query = this.departmentSearchQuery.toLowerCase();
    const index = text.toLowerCase().indexOf(query);

    if (index === -1) return text;

    const before = text.substring(0, index);
    const match = text.substring(index, index + query.length);
    const after = text.substring(index + query.length);

    return `${before}<mark>${match}</mark>${after}`;
  }
  // Load document counts for all accessible departments
  loadDocumentCountsForDepartments(): void {
    const promises = this.departments.map(dept =>
      this.loadDocumentCountForDepartment(dept.dept_id)
    );

    Promise.all(promises).then(() => {
      console.log('All department counts loaded:', this.departments);
      this.isLoading = false;
    }).catch((error) => {
      console.error('Error loading document counts:', error);
      this.isLoading = false;
    });
  }

  // Load document count for a specific department
  loadDocumentCountForDepartment(deptId: string): Promise<void> {
    return new Promise((resolve) => {
      if (!this.canAccessDepartment(deptId)) {
        resolve();
        return;
      }

      // Use different endpoints based on user role
      let url: string;
      if (this.hasAdminAccess()) {
        url = `${environment.documentUploadUrl}/api/archive/admin/documents/by-department/${deptId}`;
      } else {
        url = `${environment.documentUploadUrl}/api/archive/getAllDocument`;
      }

      const headers = this.getHeaders();

      this.http.get<any>(url, { headers }).subscribe({
        next: (response) => {
          console.log(`Loading document count for department ${deptId}:`, response);

          let documents = [];
          if (response && response.data && Array.isArray(response.data)) {
            documents = response.data;
          } else if (Array.isArray(response)) {
            documents = response;
          }

          // CRITICAL FIX: Properly filter documents for department count
          let accessibleDocs: DocumentItem[] = [];

          if (this.hasAdminAccess()) {
            // For admin, use the department-specific endpoint - all docs belong to the department
            accessibleDocs = documents.filter((doc: DocumentItem) =>
              this.canViewDocument(doc)
            );
          } else {
            // For employee/manager, filter by department and viewing permissions
            accessibleDocs = documents.filter((doc: DocumentItem) =>
              doc.deptId === deptId && this.canViewDocument(doc)
            );
          }

          const dept = this.departments.find(d => d.dept_id === deptId);
          if (dept) {
            dept.documentCount = accessibleDocs.length;
            console.log(`Department ${dept.dept_name} count updated:`, dept.documentCount);
          }
          resolve();
        },
        error: (error) => {
          console.error(`Error loading count for department ${deptId}:`, error);
          const dept = this.departments.find(d => d.dept_id === deptId);
          if (dept) {
            dept.documentCount = 0;
          }
          resolve();
        }
      });
    });
  }

  // ENHANCED: Document retrieval with better filtering
  loadDocumentsByDepartment(deptId: string): void {
    console.log('Loading documents for department:', deptId, 'User role:', this.userProfile?.roleName);

    if (!this.canAccessDepartment(deptId)) {
      console.error('Access denied to department:', deptId);
      alert('You do not have permission to access this department.');
      return;
    }

    this.isDepartmentLoading = true;

    // Use different endpoints based on user role
    let url: string;
    if (this.hasAdminAccess()) {
      url = `${environment.documentUploadUrl}/api/archive/admin/documents/by-department/${deptId}`;
    } else {
      url = `${environment.documentUploadUrl}/api/archive/getAllDocument`;
    }

    const headers = this.getHeaders();

    console.log('Loading documents from URL:', url);

    this.http.get<any>(url, { headers }).subscribe({
      next: (response) => {
        console.log('Documents API Response for department:', deptId, response);

        let documents = [];
        if (response && response.data && Array.isArray(response.data)) {
          documents = response.data;
        } else if (Array.isArray(response)) {
          documents = response;
        }

        console.log('Raw documents found:', documents.length);

        // CRITICAL FIX: Apply proper role-based filtering
        if (this.hasAdminAccess()) {
          // For admin using department-specific endpoint, all docs belong to the requested department
          this.documents = documents.filter((doc: DocumentItem) =>
            this.canViewDocument(doc)
          );
        } else {
          // For employee/manager using getAllDocument, filter by department
          this.documents = documents.filter((doc: DocumentItem) =>
            doc.deptId === deptId && this.canViewDocument(doc)
          );
        }

        console.log('Filtered documents for user:', this.documents.length);

        // Debug: Log document department associations
        this.documents.forEach((doc, index) => {
          console.log(`Document ${index + 1}:`, {
            fileName: doc.userInputFileName,
            deptId: doc.deptId,
            targetDeptId: deptId,
            match: doc.deptId === deptId
          });
        });

        // Sort by creation date (newest first)
        this.documents.sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        this.applyFilters();
        this.isDepartmentLoading = false;
        this.isLoading = false;
      },
      error: (error) => {
        console.error('Error loading documents:', error);
        this.isDepartmentLoading = false;
        this.isLoading = false;

        if (error.status === 404) {
          console.log('No documents found, showing empty state');
          this.documents = [];
          this.filteredDocuments = [];
        } else if (error.status === 403) {
          alert('You do not have permission to access these documents.');
          this.documents = [];
          this.filteredDocuments = [];
        } else {
          alert('Failed to load documents: ' + (error.error?.message || 'Please try again'));
          this.documents = [];
          this.filteredDocuments = [];
        }
      }
    });
  }

  // Select department and show its documents
  selectDepartment(department: Department): void {
    if (!this.canAccessDepartment(department.dept_id)) {
      alert('You do not have permission to access this department.');
      return;
    }

    console.log('Selecting department:', department);

    this.departments.forEach(dept => dept.isActive = dept.dept_id === department.dept_id);

    this.selectedDepartment = department;
    this.showDepartmentFolders = false;

    this.loadDocumentsByDepartment(department.dept_id);
  }

  // Select department and open upload modal
  selectDepartmentAndUpload(department: Department, event: Event): void {
    event.stopPropagation();

    if (!this.canUploadToDepartment(department.dept_id)) {
      alert('You do not have permission to upload to this department.');
      return;
    }

    console.log('Selecting department for upload:', department);

    // FIXED: For admin, set the upload department
    if (this.hasAdminAccess()) {
      this.selectedUploadDepartment = department;
    } else {
      this.selectedDepartment = department;
    }

    this.openUploadModal();
  }

  // Go back to department view
  backToDepartments(): void {
    if (this.isEmployee || (this.isManager && this.managedDepartment)) {
      return;
    }

    this.showDepartmentFolders = true;
    this.selectedDepartment = null;
    this.documents = [];
    this.filteredDocuments = [];
    this.searchQuery = '';
    this.selectedFileType = '';
    this.selectedYear = new Date().getFullYear();

    this.departments.forEach(dept => dept.isActive = false);
    this.loadDocumentCountsForDepartments();
  }

  // Get HTTP headers for API calls
  private getHeaders(): HttpHeaders {
    return new HttpHeaders({
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.authService.getToken()}`
    });
  }

  // Apply all filters
  applyFilters(): void {
    let filtered = [...this.documents];

    if (this.searchQuery.trim()) {
      const query = this.searchQuery.toLowerCase();
      filtered = filtered.filter(doc => {
        const fileName = (doc.userInputFileName || '').toLowerCase();
        const createdBy = (doc.createdName || '').toLowerCase();
        const department = (doc.createdDeptName || '').toLowerCase();
        const documentCode = (doc.documentCode || '').toLowerCase();

        return fileName.includes(query) ||
          createdBy.includes(query) ||
          department.includes(query) ||
          documentCode.includes(query);
      });
    }

    if (this.selectedFileType) {
      filtered = filtered.filter(doc => {
        const fileName = doc.userInputFileName || '';
        return fileName.toLowerCase().endsWith(this.selectedFileType.toLowerCase());
      });
    }

    if (this.selectedYear) {
      filtered = filtered.filter(doc => {
        if (!doc.createdAt) return false;
        const docYear = new Date(doc.createdAt).getFullYear();
        return docYear === this.selectedYear;
      });
    }

    this.filteredDocuments = filtered;
  }

  searchDocuments(): void {
    this.applyFilters();
  }

  filterByType(): void {
    this.applyFilters();
  }

  filterByYear(): void {
    this.applyFilters();
  }

  // UPDATED: Enhanced openUploadModal with conditional department selection logic
  openUploadModal(): void {
    // For admin, handle department selection based on current view
    if (this.hasAdminAccess()) {
      if (this.availableUploadDepartments.length === 0) {
        alert('No departments available for upload. Please try again later.');
        return;
      }

      // UPDATED: If we're in a specific department view, use that department
      if (!this.shouldShowDepartmentFolders() && this.selectedDepartment) {
        // Admin is viewing a specific department - set that as upload target
        this.selectedUploadDepartment = this.selectedDepartment;
        console.log('Admin upload modal opened for specific department:', this.selectedDepartment.dept_name);
      } else {
        // Admin is in department folders view - allow dropdown selection
        if (!this.selectedUploadDepartment && this.availableUploadDepartments.length > 0) {
          this.selectedUploadDepartment = this.availableUploadDepartments[0];
        }
        console.log('Admin upload modal opened with dropdown selection');
      }

      this.showUploadModal = true;
      this.resetUploadForm();
      return;
    }

    // For employees, use their department
    if (this.isEmployee) {
      if (this.userDepartment) {
        this.selectedDepartment = this.userDepartment;
      }
      this.showUploadModal = true;
      this.resetUploadForm();
      return;
    }

    // For managers, use their managed department
    if (this.isManager && this.managedDepartment) {
      this.selectedDepartment = this.managedDepartment;
      this.showUploadModal = true;
      this.resetUploadForm();
      return;
    }

    alert('Unable to determine target department for upload.');
  }

  closeUploadModal(): void {
    this.showUploadModal = false;
    this.resetUploadForm();
  }

  private resetUploadForm(): void {
    this.selectedFile = null;
    this.fileName = '';
    this.visibleOnlyToMe = false;
  }

  // FIXED: Admin department selection change handler
  onUploadDepartmentChange(): void {
    if (this.hasAdminAccess() && this.selectedUploadDepartment) {
      console.log('ADMIN DEPARTMENT SELECTION CHANGED:', {
        selectedDept: this.selectedUploadDepartment,
        deptId: this.selectedUploadDepartment.dept_id,
        deptName: this.selectedUploadDepartment.dept_name,
        deptCode: this.selectedUploadDepartment.dept_code
      });
    }
  }

  // Add method to verify admin can upload to selected department
  validateAdminUploadDepartment(): boolean {
    if (!this.hasAdminAccess()) return false;

    if (!this.selectedUploadDepartment) {
      console.error('No department selected for admin upload');
      return false;
    }

    if (!this.selectedUploadDepartment.dept_id) {
      console.error('Selected department has no ID:', this.selectedUploadDepartment);
      return false;
    }

    console.log('Admin upload department validation passed:', {
      deptId: this.selectedUploadDepartment.dept_id,
      deptName: this.selectedUploadDepartment.dept_name
    });

    return true;
  }

  validateFile(file: File): { valid: boolean; message?: string } {
    const maxSize = 50 * 1024 * 1024;
    if (file.size > maxSize) {
      return {
        valid: false,
        message: 'File size must be less than 50MB'
      };
    }

    const allowedExtensions = [
      'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv',
      'zip', 'ppt', 'pptx', 'txt', 'jpg', 'jpeg', 'png'
    ];

    const fileExtension = this.getFileExtension(file.name);
    if (!allowedExtensions.includes(fileExtension)) {
      return {
        valid: false,
        message: `File type .${fileExtension} is not allowed. Supported types: ${allowedExtensions.join(', ')}`
      };
    }

    return { valid: true };
  }

  onFileSelected(event: any): void {
    const file = event.target.files[0];
    if (file) {
      const validation = this.validateFile(file);
      if (!validation.valid) {
        alert(validation.message);
        event.target.value = '';
        return;
      }

      this.selectedFile = file;
      if (!this.fileName) {
        this.fileName = file.name.split('.')[0];
      }
    }
  }

  // UPDATED: Enhanced upload file method with conditional department handling
  uploadFile(): void {
    if (!this.selectedFile || !this.fileName.trim()) {
      alert('Please select a file and enter a display name');
      return;
    }

    // UPDATED: Get target department based on user role and current view
    let targetDepartment: Department | null = null;
    let targetDeptId: string = '';

    if (this.hasAdminAccess()) {
      if (this.shouldShowDepartmentFolders()) {
        // Admin is in department folders view - use dropdown selection
        if (!this.selectedUploadDepartment) {
          alert('Please select a department for upload.');
          return;
        }
        targetDepartment = this.selectedUploadDepartment;
        targetDeptId = targetDepartment.dept_id;

        console.log('ADMIN UPLOAD (Department Folders) - Selected Department:', {
          dept_id: targetDepartment.dept_id,
          dept_name: targetDepartment.dept_name,
          dept_code: targetDepartment.dept_code,
          uploadMethod: 'dropdown_selection'
        });
      } else {
        // Admin is viewing specific department - use that department
        if (!this.selectedDepartment) {
          alert('No department selected for upload.');
          return;
        }
        targetDepartment = this.selectedDepartment;
        targetDeptId = targetDepartment.dept_id;

        console.log('ADMIN UPLOAD (Specific Department) - Using Current Department:', {
          dept_id: targetDepartment.dept_id,
          dept_name: targetDepartment.dept_name,
          dept_code: targetDepartment.dept_code,
          uploadMethod: 'current_department'
        });
      }
    } else if (this.isEmployee) {
      targetDepartment = this.getUploadTargetDepartment();
      targetDeptId = this.userDepartmentId;
    } else if (this.isManager) {
      targetDepartment = this.managedDepartment;
      targetDeptId = this.userDepartmentId;
    }

    if (!targetDeptId || targetDeptId.trim() === '') {
      alert('Unable to determine target department for upload.');
      console.error('Invalid department ID:', targetDeptId);
      return;
    }

    // Validate file
    const validation = this.validateFile(this.selectedFile);
    if (!validation.valid) {
      alert(validation.message);
      return;
    }

    this.isLoading = true;

    let url: string;
    let formData = new FormData();
    let headers: HttpHeaders;

    // UPDATED: Admin upload logic with better department handling
    if (this.hasAdminAccess()) {
      // Use admin endpoint with department in URL
      url = `${environment.documentUploadUrl}/api/archive/upload/admin/${targetDeptId}`;

      formData.append('file', this.selectedFile);
      formData.append('fileName', this.fileName.trim());
      formData.append('userInputFileName', this.fileName.trim());

      // Admin context fields
      if (this.userProfile?.empId) {
        formData.append('adminEmpId', this.userProfile.empId);
        formData.append('uploadedByAdminEmpId', this.userProfile.empId);
      }

      // Explicitly set target department
      formData.append('targetDeptId', targetDeptId);
      formData.append('forceDeptId', targetDeptId);

      headers = new HttpHeaders({
        'Authorization': `Bearer ${this.authService.getToken()}`
      });

      console.log('ADMIN UPLOAD PAYLOAD:', {
        endpoint: url,
        targetDeptId: targetDeptId,
        targetDeptName: targetDepartment?.dept_name,
        fileName: this.fileName,
        adminEmpId: this.userProfile?.empId,
        uploadMethod: this.shouldShowDepartmentFolders() ? 'dropdown' : 'current_department'
      });

    } else {
      // Employee/Manager: Use regular upload endpoint
      url = `${environment.documentUploadUrl}/api/archive/upload`;

      formData.append('file', this.selectedFile);
      formData.append('fileName', this.fileName.trim());
      formData.append('visibleOnlyToMe', this.visibleOnlyToMe.toString());

      if (this.userProfile?.empId) {
        formData.append('empId', this.userProfile.empId);
      }

      formData.append('deptId', targetDeptId);

      headers = new HttpHeaders({
        'Authorization': `Bearer ${this.authService.getToken()}`
      });

      console.log('EMPLOYEE/MANAGER UPLOAD PAYLOAD:', {
        endpoint: url,
        empId: this.userProfile?.empId,
        fileName: this.fileName,
        private: this.visibleOnlyToMe,
        deptId: targetDeptId
      });
    }

    this.http.post<any>(url, formData, { headers }).subscribe({
      next: (response) => {
        console.log('UPLOAD SUCCESS RESPONSE:', response);
        this.isLoading = false;

        // Verify the uploaded document went to the correct department
        if (response && response.data && response.data.deptId) {
          console.log('VERIFICATION - Document saved to department:', {
            expectedDeptId: targetDeptId,
            actualDeptId: response.data.deptId,
            match: response.data.deptId === targetDeptId,
            uploadMethod: this.hasAdminAccess() && this.shouldShowDepartmentFolders() ? 'dropdown' : 'direct'
          });

          if (response.data.deptId !== targetDeptId) {
            console.error('DEPARTMENT MISMATCH DETECTED!', {
              expected: targetDeptId,
              actual: response.data.deptId,
              targetDeptName: targetDepartment?.dept_name
            });
            alert(`Warning: Document may have been uploaded to the wrong department. Expected: ${targetDepartment?.dept_name}, but it might have gone elsewhere. Please verify.`);
          }
        }

        let successMessage = `File uploaded successfully to ${targetDepartment?.dept_name || 'your department'}!`;
        alert(successMessage);
        this.closeUploadModal();

        // Refresh the view
        this.refreshCurrentView(targetDepartment);
      },
      error: (error) => {
        console.error('UPLOAD ERROR:', error);
        this.isLoading = false;

        let errorMessage = 'Upload failed: ';
        if (error.status === 400) {
          errorMessage += 'Invalid file or parameters. Please check your file and try again.';
        } else if (error.status === 403) {
          errorMessage += 'You do not have permission to upload files to this department.';
        } else if (error.status === 413) {
          errorMessage += 'File is too large. Maximum size is 50MB.';
        } else if (error.status === 422) {
          errorMessage += 'Invalid department or employee mapping. Please contact administrator.';
        } else {
          errorMessage += (error.error?.message || 'Please try again');
        }

        alert(errorMessage);
      }
    });
  }
  // FIXED: Enhanced refresh method
  private refreshCurrentView(targetDepartment: Department): void {
    console.log('REFRESHING VIEW AFTER UPLOAD:', {
      targetDeptId: targetDepartment.dept_id,
      targetDeptName: targetDepartment.dept_name,
      currentSelectedDept: this.selectedDepartment?.dept_id,
      showingFolders: this.showDepartmentFolders,
      userRole: this.userProfile?.roleName
    });

    if (this.hasAdminAccess()) {
      // For admin, refresh based on current view
      if (this.showDepartmentFolders) {
        // Refresh department document count for the uploaded department
        console.log('Refreshing department count for:', targetDepartment.dept_name);
        this.loadDocumentCountForDepartment(targetDepartment.dept_id);
      } else if (this.selectedDepartment?.dept_id === targetDepartment.dept_id) {
        // If currently viewing the same department, reload its documents
        console.log('Reloading documents for currently viewed department:', targetDepartment.dept_name);
        this.loadDocumentsByDepartment(targetDepartment.dept_id);
      } else {
        // If viewing a different department, just update the count for the uploaded department
        console.log('Updating count for non-current department:', targetDepartment.dept_name);
        this.loadDocumentCountForDepartment(targetDepartment.dept_id);
      }
    } else if (this.isEmployee || this.isManager) {
      // For employee/manager, reload their department documents if it matches
      if (this.userDepartmentId === targetDepartment.dept_id) {
        console.log('Reloading user department documents');
        this.loadDocumentsByDepartment(this.userDepartmentId);
      }
    }
  }

  shouldShowDepartmentFolders(): boolean {
    if (this.isEmployee || (this.isManager && this.managedDepartment)) {
      return false;
    }
    return this.showDepartmentFolders;
  }

  shouldShowBackButton(): boolean {
    if (this.isEmployee || (this.isManager && this.managedDepartment)) {
      return false;
    }
    return !this.showDepartmentFolders;
  }

  getEmployeeDepartmentHeaderText(): string {
    if (this.isManager && this.managedDepartment) {
      return `${this.getDepartmentDisplayName(this.managedDepartment)} - Manager View`;
    }
    if (this.userDepartment) {
      return `${this.getDepartmentDisplayName(this.userDepartment)}`;
    }
    return 'Your Department Documents';
  }

viewDocument(docItem: DocumentItem): void {
  if (!docItem.documentCode) {
    alert('Document code not available');
    return;
  }

  if (!this.canViewDocument(docItem)) {
    alert('You do not have permission to view this document');
    return;
  }

  console.log('Viewing document:', docItem.documentCode, docItem.userInputFileName);

  // Construct the view endpoint URL
  const viewUrl = `${environment.documentUploadUrl}/api/archive/view/${docItem.documentCode}`;
  
  // Add authorization token to headers
  const headers = new HttpHeaders({
    'Authorization': `Bearer ${this.authService.getToken()}`
  });

  console.log('Opening document in new tab from:', viewUrl);

  // Make the API call to get the document and open in new tab
  this.http.get(viewUrl, { 
    headers, 
    responseType: 'blob',
    observe: 'response'
  }).subscribe({
    next: (response) => {
      console.log('View endpoint response:', response);
      
      if (response.body && response.body.size > 0) {
        const blob = response.body;
        const objectUrl = window.URL.createObjectURL(blob);
        
        // Open in new tab
        const newWindow = window.open(objectUrl, '_blank');
        
        if (!newWindow) {
          // Fallback to download if popup is blocked
          alert('Popup blocked. Please allow popups for this site or download the document instead.');
          this.downloadDocument(docItem.documentCode);
        } else {
          // Clean up URL after a while
          setTimeout(() => window.URL.revokeObjectURL(objectUrl), 20000);
        }
      } else {
        throw new Error('Empty document received from view endpoint');
      }
    },
    error: (error) => {
      console.error('Failed to view document via API:', error);
      
      // Fallback to download if view fails
      console.log('View failed, attempting download instead...');
      this.downloadDocument(docItem.documentCode);
    }
  });
}
// Keep the handleViewError method for error handling
  private downloadAndViewDocument(docItem: DocumentItem): void {
    const downloadUrl = `${environment.documentUploadUrl}/api/archive/downloadFile/${docItem.documentCode}`;
    const headers = new HttpHeaders({
      'Authorization': `Bearer ${this.authService.getToken()}`
    });

    console.log('Downloading document for viewing:', downloadUrl);

    this.http.get(downloadUrl, {
      headers,
      responseType: 'blob',
      observe: 'response'
    }).subscribe({
      next: (response) => {
        console.log('Document downloaded for viewing:', response);
        const blob = response.body;

        if (blob && blob.size > 0) {
          const objectUrl = window.URL.createObjectURL(blob);
          const extension = this.getFileExtension(docItem.userInputFileName || '');

          if (this.shouldOpenInNewTab(extension)) {
            const newWindow = window.open(objectUrl, '_blank');
            if (!newWindow) {
              this.openBlobInModal(objectUrl, docItem);
            } else {
              setTimeout(() => window.URL.revokeObjectURL(objectUrl), 20000);
            }
          } else {
            this.openBlobInModal(objectUrl, docItem);
          }
        } else {
          throw new Error('Empty document received');
        }
      },
      error: (error) => {
        console.error('Failed to download document for viewing:', error);
        this.handleViewError(error);
      }
    });
  }

  private openBlobInModal(objectUrl: string, docItem: DocumentItem): void {
  try {
    this.safeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl);
    this.showViewModal = true;
    this.iframeLoaded = false;
    this.iframeError = false;

    // Store the original close method and override to clean up the URL
    const originalCloseModal = this.closeViewModal.bind(this);
    this.closeViewModal = () => {
      window.URL.revokeObjectURL(objectUrl);
      originalCloseModal();
    };

    console.log('Document opened in modal viewer from view endpoint');
  } catch (error) {
    console.error('Error creating safe URL:', error);
    window.URL.revokeObjectURL(objectUrl);
    alert('Unable to open document viewer. Please try downloading the document.');
  }
}

  private shouldOpenInNewTab(extension: string): boolean {
    const newTabTypes = ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg'];
    return newTabTypes.includes(extension.toLowerCase());
  }

 closeViewModal(): void {
  this.showViewModal = false;

  if (this.safeUrl) {
    const url = (this.safeUrl as any).changingThisBreaksApplicationSecurity;
    if (url && url.startsWith('blob:')) {
      window.URL.revokeObjectURL(url);
    }
  }

  this.safeUrl = null;
  this.selectedDocument = null;
  this.iframeLoaded = false;
  this.iframeError = false;
    // Reset the close method to original
  this.closeViewModal = this.originalCloseViewModal;
  }
// Add this at the class level to store the original method
private originalCloseViewModal: () => void;
  onIframeLoad(): void {
    this.iframeLoaded = true;
    this.iframeError = false;
    console.log('Iframe loaded successfully');
  }

  onIframeError(): void {
    this.iframeError = true;
    this.iframeLoaded = false;
    console.error('Iframe failed to load');
  }

  retryIframe(): void {
    this.iframeError = false;
    this.iframeLoaded = false;

    if (this.selectedDocument) {
      this.downloadAndViewDocument(this.selectedDocument);
    }
  }

  shouldUseIframe(): boolean {
    if (!this.selectedDocument) return false;

    const extension = this.getFileExtension(this.selectedDocument.userInputFileName || '');
    const iframeTypes = ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg'];
    return iframeTypes.includes(extension.toLowerCase());
  }

  isDownloading(documentCode: string): boolean {
    return this.downloadingDocs.has(documentCode);
  }

  downloadDocument(documentCode: string, event?: Event): void {
    if (!documentCode) {
      alert('Document code not available');
      return;
    }

    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }

    const doc = this.filteredDocuments.find(d => d.documentCode === documentCode) ||
      this.documents.find(d => d.documentCode === documentCode);

    if (doc && !this.canDownloadDocument(doc)) {
      alert('You do not have permission to download this document');
      return;
    }

    if (this.isDownloading(documentCode)) {
      return;
    }

    this.downloadingDocs.add(documentCode);

    const downloadUrl = `${environment.documentUploadUrl}/api/archive/downloadFile/${documentCode}`;
    const headers = new HttpHeaders({
      'Authorization': `Bearer ${this.authService.getToken()}`,
      'Accept': '*/*'
    });

    this.http.get(downloadUrl, {
      headers,
      responseType: 'blob',
      observe: 'response'
    }).subscribe({
      next: (response) => {
        const blob = response.body;

        if (blob && blob.size > 0) {
          const filename = this.getDownloadFilename(documentCode, response);
          const correctedBlob = this.createCorrectedBlob(blob, filename);

          const url = window.URL.createObjectURL(correctedBlob);
          const link = document.createElement('a');
          link.href = url;
          link.download = filename;
          link.style.display = 'none';
          document.body.appendChild(link);
          link.click();

          setTimeout(() => {
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
          }, 100);
        } else {
          throw new Error('Empty file received');
        }

        this.downloadingDocs.delete(documentCode);
      },
      error: (error) => {
        console.error('Download failed:', error);
        this.downloadingDocs.delete(documentCode);
        this.handleDownloadError(error, documentCode);
      }
    });
  }

  private createCorrectedBlob(originalBlob: Blob, filename: string): Blob {
    const extension = this.getFileExtension(filename);

    const mimeTypes: { [key: string]: string } = {
      'csv': 'text/csv',
      'txt': 'text/plain',
      'pdf': 'application/pdf',
      'doc': 'application/msword',
      'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'xls': 'application/vnd.ms-excel',
      'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'ppt': 'application/vnd.ms-powerpoint',
      'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    };

    const correctMimeType = mimeTypes[extension] || 'application/octet-stream';
    return new Blob([originalBlob], { type: correctMimeType });
  }

  private getDownloadFilename(documentCode: string, response: any): string {
    const doc = this.filteredDocuments.find(d => d.documentCode === documentCode) ||
      this.documents.find(d => d.documentCode === documentCode);

    let filename = `document_${documentCode}`;

    if (doc && doc.userInputFileName) {
      filename = doc.userInputFileName;

      const hasExtension = filename.includes('.');
      if (!hasExtension) {
        const contentType = response.headers.get('Content-Type');
        const extension = this.getExtensionFromContentType(contentType);
        if (extension) {
          filename += `.${extension}`;
        }
      }

      return filename;
    }

    const contentDisposition = response.headers.get('Content-Disposition');
    if (contentDisposition) {
      const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
      if (filenameMatch && filenameMatch[1]) {
        filename = filenameMatch[1].replace(/['"]/g, '');
      }
    }

    return filename;
  }

  private getExtensionFromContentType(contentType: string | null): string {
    if (!contentType) return '';

    const typeMap: { [key: string]: string } = {
      'text/csv': 'csv',
      'text/plain': 'txt',
      'application/pdf': 'pdf',
      'application/msword': 'doc',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
      'application/vnd.ms-excel': 'xls',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
      'application/vnd.ms-powerpoint': 'ppt',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
    };

    const cleanContentType = contentType.split(';')[0].trim().toLowerCase();
    return typeMap[cleanContentType] || '';
  }

  private handleDownloadError(error: any, documentCode: string): void {
    console.error('Download error details:', error);

    let errorMessage = 'Failed to download file.';

    if (error.status === 400) {
      errorMessage = 'Bad request. The document code might be invalid.';
    } else if (error.status === 401) {
      errorMessage = 'Authentication failed. Please login again.';
    } else if (error.status === 403) {
      errorMessage = 'You do not have permission to download this document.';
    } else if (error.status === 404) {
      errorMessage = 'Document not found. It might have been deleted.';
    } else if (error.status === 500) {
      errorMessage = 'Server error. Please try again later.';
    }

    alert(errorMessage);
  }

  private handleViewError(error: any): void {
    console.error('View error details:', error);

    let errorMessage = 'Failed to view document.';

    if (error.status === 400) {
      errorMessage = 'Document cannot be viewed. Try downloading instead.';
    } else if (error.status === 401) {
      errorMessage = 'Authentication failed. Please login again.';
    } else if (error.status === 403) {
      errorMessage = 'You do not have permission to view this document.';
    } else if (error.status === 404) {
      errorMessage = 'Document not found. It might have been deleted.';
    } else if (error.status === 500) {
      errorMessage = 'Server error. Please try again later.';
    }

    alert(errorMessage);
  }

  // Utility methods
  getFileIconClass(fileName: string): string {
    if (!fileName) return 'fas fa-file';

    const extension = this.getFileExtension(fileName);
    const iconMap: { [key: string]: string } = {
      'pdf': 'fas fa-file-pdf',
      'doc': 'fas fa-file-word',
      'docx': 'fas fa-file-word',
      'xls': 'fas fa-file-excel',
      'xlsx': 'fas fa-file-excel',
      'csv': 'fas fa-file-csv',
      'ppt': 'fas fa-file-powerpoint',
      'pptx': 'fas fa-file-powerpoint',
      'txt': 'fas fa-file-alt',
      'zip': 'fas fa-file-archive',
    };

    return iconMap[extension] || 'fas fa-file';
  }

  getFileIconColor(fileName: string): string {
    if (!fileName) return '#6b7280';

    const extension = this.getFileExtension(fileName);
    const colorMap: { [key: string]: string } = {
      'pdf': '#dc2626',
      'doc': '#2563eb',
      'docx': '#2563eb',
      'xls': '#059669',
      'xlsx': '#059669',
      'csv': '#10b981',
      'ppt': '#ea580c',
      'pptx': '#ea580c',
      'txt': '#6b7280',
      'zip': '#f59e0b',
    };

    return colorMap[extension] || '#6b7280';
  }

  getFileExtension(fileName: string): string {
    if (!fileName || typeof fileName !== 'string') return '';
    const parts = fileName.split('.');
    return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
  }

  formatFileSize(bytes: number): string {
    if (!bytes || bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  formatDate(dateString: string): string {
    if (!dateString) return '';

    try {
      const date = new Date(dateString);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');

      return `${year}-${month}-${day}`;
    } catch {
      return '';
    }
  }

  getDisplayName(doc: DocumentItem): string {
    return doc.userInputFileName || 'Unknown File';
  }

  getUploadedBy(doc: DocumentItem): string {
    return doc.createdName || 'Unknown';
  }

  getDepartmentName(doc: DocumentItem): string {
    return doc.createdDeptName || 'Unknown';
  }

  getCreatedDate(doc: DocumentItem): string {
    return this.formatDate(doc.createdAt);
  }

  highlightText(text: string): string {
    if (!this.searchQuery.trim() || !text) return text;

    const query = this.searchQuery.toLowerCase();
    const index = text.toLowerCase().indexOf(query);

    if (index === -1) return text;

    const before = text.substring(0, index);
    const match = text.substring(index, index + query.length);
    const after = text.substring(index + query.length);

    return `${before}<mark>${match}</mark>${after}`;
  }

  getFileTypeDisplayName(extension: string): string {
    const typeNames: { [key: string]: string } = {
      'pdf': 'PDF',
      'doc': 'Word Document',
      'docx': 'Word Document',
      'xls': 'Excel Spreadsheet',
      'xlsx': 'Excel Spreadsheet',
      'csv': 'CSV File',
      'ppt': 'PowerPoint',
      'pptx': 'PowerPoint',
      'txt': 'Text File',
      'zip': 'ZIP Archive',
    };

    return typeNames[extension] || extension.toUpperCase();
  }

  getDepartmentIcon(departmentName: string): string {
    const deptName = departmentName.toLowerCase();
    const iconMap: { [key: string]: string } = {
      'cso': 'fas fa-shield-alt',
      'smd': 'bi bi-bag-check',
      'dismd': 'fas fa-database',
      'e-centric': 'fas fa-laptop-code',
      'management': 'fas fa-chart-line',
      'account': 'fas fa-calculator',
      'supporting': 'fas fa-users',
      'staff': 'fas fa-users-cog',
      'driver': 'bi bi-car-front'
    };

    for (const [key, icon] of Object.entries(iconMap)) {
      if (deptName.includes(key)) {
        return icon;
      }
    }

    return 'fas fa-building';
  }

  getSelectedDepartmentColorIndex(): number {
    if (!this.selectedDepartment) return 0;
    return this.departments.findIndex(d => d.dept_id === this.selectedDepartment?.dept_id);
  }

  getDepartmentDisplayName(department: Department): string {
    if (department.branch_name && department.branch_name !== 'Thimphu Main Branch') {
      // return `${department.dept_name} - ${department.branch_name}`;
    }
    return department.dept_name;
  }

  getDepartmentSubtitle(department: Department): string {
    const parts = [];
    if (department.dept_code) {
      parts.push(department.dept_code);
    }
    if (department.branch_name) {
      parts.push(department.branch_name);
    }
    return parts.join(' • ');
  }

  getDepartmentColor(index: number): string {
    const colors = [
      '#3b82f6', '#059669', '#dc2626', '#ea580c', '#7c3aed',
      '#0891b2', '#be185d', '#4338ca', '#059669', '#b91c1c'
    ];
    return colors[index % colors.length];
  }

  getUserRoleDisplayName(): string {
    if (!this.userProfile) return 'User';

    const roleDisplayMap: { [key: string]: string } = {
      'Admin': 'Administrator',
      'HR': 'Human Resources',
      'Manager': 'Department Manager',
      'Employee': 'Employee',
      'CTO': 'Chief Technology Officer'
    };

    let roleName = roleDisplayMap[this.userProfile.roleName] || this.userProfile.roleName;

    if (this.isManager && this.managedDepartment) {
      roleName += ` - ${this.managedDepartment.dept_name}`;
    } else if (this.isEmployee && this.userProfile.deptName) {
      roleName += ` - ${this.userProfile.deptName}`;
    }

    return roleName;
  }

  getAccessibleDepartmentsCount(): number {
    if (this.hasAdminAccess()) {
      return this.departments.length;
    }
    return this.departments.filter(dept => this.canAccessDepartment(dept.dept_id)).length;
  }

  getTotalDocumentsCount(): number {
    if (this.hasAdminAccess()) {
      return this.departments.reduce((total, dept) => total + (dept.documentCount || 0), 0);
    }

    return this.departments.reduce((total, dept) => {
      if (this.canAccessDepartment(dept.dept_id)) {
        return total + (dept.documentCount || 0);
      }
      return total;
    }, 0);
  }

  private updateUserProfileWithDepartmentName(): void {
    if (this.userProfile && this.userProfile.deptId && this.departments.length > 0) {
      const userDept = this.departments.find(d => d.dept_id === this.userProfile!.deptId);
      if (userDept) {
        this.userProfile.deptName = userDept.dept_name;
        if (!this.userDepartment) {
          this.userDepartment = userDept;
        }
      }
    }
  }

  exportDocuments(): void {
    if (this.filteredDocuments.length === 0) {
      alert('No documents to export');
      return;
    }

    const headers = this.isEmployee
      ? ['File Name', 'Upload Date', 'Document Code', 'Privacy']
      : ['File Name', 'Uploaded By', 'Upload Date', 'Document Code', 'Privacy'];

    const csvContent = [
      headers.join(','),
      ...this.filteredDocuments.map(doc => {
        const baseData = [
          `"${doc.userInputFileName || ''}"`,
          `"${this.formatDate(doc.createdAt)}"`,
          `"${doc.documentCode || ''}"`,
          `"${doc.visibleOnlyToMe ? 'Private' : 'Public'}"`
        ];

        if (!this.isEmployee) {
          baseData.splice(1, 0, `"${doc.createdName || ''}"`);
        }

        return baseData.join(',');
      })
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);

    const deptName = this.selectedDepartment?.dept_name || 'Department';
    const userRole = this.isManager ? 'Manager' : 'Employee';
    const filename = `${deptName}_Documents_${userRole}_${new Date().toISOString().split('T')[0]}.csv`;

    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
// Add this method to your DocumentArchivalComponent
loadDocumentsForEmployee(empId: string, deptId: string): void {
  console.log('Loading documents for employee:', empId, 'in department:', deptId);
  
  this.isDepartmentLoading = true;
  
  const url = `${environment.documentUploadUrl}/api/archive/getAllDocument`;
  const headers = this.getHeaders();

  this.http.get<any>(url, { headers }).subscribe({
    next: (response) => {
      console.log('Documents API Response:', response);

      let documents = [];
      if (response && response.data && Array.isArray(response.data)) {
        documents = response.data;
      } else if (Array.isArray(response)) {
        documents = response;
      }

      // Filter documents for the specific employee and department
      this.documents = documents.filter((doc: DocumentItem) => 
        doc.createdByEmpId === empId && doc.deptId === deptId
      );

      console.log('Filtered documents for employee:', this.documents.length);

      // Sort by creation date (newest first)
      this.documents.sort((a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

      this.applyFilters();
      this.isDepartmentLoading = false;
    },
    error: (error) => {
      console.error('Error loading employee documents:', error);
      this.isDepartmentLoading = false;
      
      if (error.status === 404) {
        console.log('No documents found for employee');
        this.documents = [];
        this.filteredDocuments = [];
      } else {
        alert('Failed to load documents: ' + (error.error?.message || 'Please try again'));
      }
    }
  });
}
  // DEBUGGING: Add method to verify document-department association
  debugCurrentState(): void {
    console.log('=== CURRENT STATE DEBUG ===');
    console.log('User Profile:', this.userProfile);
    console.log('User Role Flags:', {
      isAdmin: this.isAdmin,
      isHR: this.isHR,
      isManager: this.isManager,
      isEmployee: this.isEmployee
    });
    console.log('Department Info:', {
      userDepartmentId: this.userDepartmentId,
      selectedDepartment: this.selectedDepartment,
      userDepartment: this.userDepartment,
      managedDepartment: this.managedDepartment,
      selectedUploadDepartment: this.selectedUploadDepartment
    });
    console.log('Documents:', {
      totalDocuments: this.documents.length,
      filteredDocuments: this.filteredDocuments.length,
      documents: this.documents.map(doc => ({
        fileName: doc.userInputFileName,
        deptId: doc.deptId,
        createdBy: doc.createdByEmpId,
        private: doc.visibleOnlyToMe
      }))
    });
    console.log('=== END DEBUG INFO ===');
  }

  // Call this method after upload and after loading documents for debugging
  private debugDocumentDepartmentMapping(): void {
    console.log('=== DEBUGGING DOCUMENT-DEPARTMENT MAPPING ===');
    console.log('User Profile:', this.userProfile);
    console.log('User Department ID:', this.userDepartmentId);
    console.log('Selected Department:', this.selectedDepartment);
    console.log('Available Departments:', this.departments);
    console.log('Documents in current view:', this.documents.length);

    this.documents.forEach((doc, index) => {
      console.log(`Document ${index + 1}:`, {
        fileName: doc.userInputFileName,
        documentCode: doc.documentCode,
        deptId: doc.deptId,
        createdBy: doc.createdByEmpId,
        createdName: doc.createdName,
        private: doc.visibleOnlyToMe,
        createdAt: doc.createdAt
      });
    });

    console.log('=== END DEBUG INFO ===');
  }
}