// Tashi Tshering

import { Component, OnInit } from '@angular/core';
import { ViewChild } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormArray, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { environment } from 'src/environments/environment';
import { catchError, throwError, tap, of, map, Observable, concatMap, from, EMPTY, take, timeout, finalize } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService, Permission } from 'src/app/core/services/auth.service';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridApi, GridReadyEvent } from 'ag-grid-community';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';

// Register AG Grid modules
ModuleRegistry.registerModules([AllCommunityModule]);

// =============================================
// INTERFACE DEFINITIONS
// =============================================
interface UserAccount {
  userId: string;
  empId: string;
  username: string;
  email: string;
  roleId: string;
  accountStatus: string;
  mustChangePassword: boolean;
  passwordChangedDate: string;
  lastLoginDate: string;
  failedLoginAttempts: number;
  accountLockedUntil: string;
  createdDate: string;
  modifiedDate: string;
  isDeptHead: boolean;
  deptId: string;
  isAccountLocked: boolean;
}
/**
 * Core employee data structures
 */
interface Department {
  dept_id: string;
  dept_name: string;
  dept_code: string;
  org_name: string;
  branch_name: string;
  budget_allocation: number;
  sub_departments_count: number;
}

interface Position {
  positionId: string;
  positionName: string;
  positionCode: string;
  deptName: string;
}

interface Grade {
  gradeId: string;
  gradeName: string;
  gradeCode: string;
  minSalary: number;
  maxSalary: number;
}

interface SalaryStructure {
  gradeId: string;
  gradeName: string;
  minSalary: number;
  maxSalary: number;
  salaryStructures: any[];
}

interface Branch {
  branchId: string;
  branchName: string;
  branchCode: string;
  dzongkhag: string;
  thromde: string;
  operationalStatus: boolean;
  organizationName: string;
}
interface DocumentType {
  id: string;           // Changed from documentTypeId
  typeName: string;     // Changed from documentTypeName
  deptId: string;
  isActive: boolean;
  createdAt: string;
  createdBy: string;
  description?: string; // Optional if not in response
}
/**
 * Employee sub-structures
 */
interface Address {
  addressId?: string;
  addressType: 'Permanent' | 'Temporary' | 'Correspondence';
  addressLine1: string;
  addressLine2: string;
  thromde: string;
  dzongkhag: string;
  country: string;
  isCurrent: boolean;
}

interface BankDetail {
  bankDetailId?: string;
  bankName: string;
  branchName: string;
  accountNumber: string;
  accountType: string;
}

interface Qualification {
  qualificationId?: string;
  institutionName: string;
  degreeName: string;
  specialization: string;
  yearOfCompletion: number;
}

interface Contact {
  contactId?: string;
  contactType: 'Email';
  email: string;
  phonePrimary: string;
  isEmergencyContact: boolean;
}

/**
 * Main Employee interface
 */
interface Employee {
  profileImage?: string;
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
  hireDate: string;
  employmentStatus: string;
  employmentType: 'Regular' | 'Contract' | 'Temporary' | 'Probation' | 'Intern' | 'Consultant';
  email: string;
  deptId?: string;
  department: string;
  location: string;
  positionId?: string;
  positionName?: string;
  shiftId?: string;
  gradeId?: string;
  basicSalary?: number;
  maxSalary?: number;
  qualifications: Qualification[];
  bankDetails: BankDetail[];
  addresses: Address[];
  contacts: Contact[];
  orgId?: string;
  branchId?: string;
  createdDate?: string;
  modifiedDate?: string;
}

interface ApiEmployeeResponse {
  employee: {
    empId: string;
    orgId: string;
    branchId: string;
    deptId: string;
    gradeId: string;
    positionId: string;
    shiftId: string;
    empCode: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    dateOfBirth: string;
    gender: string;
    maritalStatus: string | null;
    bloodGroup: string;
    nationality: string;
    socialSecurityNumber: string;
    cidNumber: string;
    hireDate: string;
    employmentStatus: string;
    employmentType: 'Regular' | 'Contract' | 'Temporary' | 'Probation' | 'Intern' | 'Consultant';
    basicSalary: number;
    maxSalary: number;
    createdDate: string;
    modifiedDate: string;
  };
  contacts: any[];
  addresses: any[];
  qualifications: any[];
  bankDetails: any[];
  history: any[];
}
interface Shift {
  shiftId: string;
  orgId: string;
  shiftName: string;
  shiftCode: string;
  startTime: string;
  endTime: string;
  breakDurationMinutes: number;
  totalWorkHours: number;
  isNightShift: boolean;
  isActive: boolean;
  createdDate: string;
  modifiedDate: string;
}

// =============================================
// COMPONENT DEFINITION
// =============================================

@Component({
  selector: 'app-emp-det',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, DatePipe, AgGridModule],
  templateUrl: './emp-det.component.html',
  styleUrls: ['./emp-det.component.scss']
})
export class EmployeeDetailComponent implements OnInit {
  // =============================================
  // COMPONENT STATE
  // =============================================

  // Form Management
  employeeForm: FormGroup;
  selectedBranchId: string = '';
  // UI State
  showViewModal = false;
  activeTab = 'All Employee';
  activeViewTab: string = '';
  searchQuery = '';
  isLoading = false;
  isSaving = false;
  errorMessage = '';

  // Data Collections
  employees: Employee[] = [];
  filteredEmployees: Employee[] = [];
  grades: Grade[] = [];
  selectedGrade: Grade | null = null;
  salaryStructure: SalaryStructure | null = null;
  tabDepartments: (Department | string)[] = ['All Employee'];
  filteredDepartments: Department[] = [];
  formDepartments: Department[] = [];
  positions: Position[] = [];
  filteredPositions: Position[] = [];
  branches: Branch[] = [];
  locations: string[] = [];
  organizations: any[] = [];
  selectedOrgId: string = '';

  // Pagination
  currentPage = 1;
  itemsPerPage = 10;
  totalItems = 0;
  pageSizeOptions = [5, 10, 25, 50];
  Math = Math;
  shifts: Shift[] = [];
  selectedShiftId: string = '';
  

  // AG Grid
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  rowData: any[] = [];
  columnDefs: ColDef[] = [
    { headerName: 'Employee ID', field: 'empCode', minWidth: 130, sortable: true, filter: true },
    { headerName: 'Employee', field: 'employeeName', flex: 1, minWidth: 180, sortable: true, filter: true,
      valueGetter: (p) => `${p.data.firstName || ''} ${p.data.middleName || ''} ${p.data.lastName || ''}`.replace(/\s+/g, ' ').trim() },
    { headerName: 'Email', field: 'email', minWidth: 200, sortable: true, filter: true },
    { headerName: 'Department', field: 'department', minWidth: 160, sortable: true, filter: true },
    { headerName: 'Position', field: 'positionName', minWidth: 160, sortable: true, filter: true },
    { headerName: 'Employee Type', field: 'employmentType', minWidth: 140, sortable: true, filter: true },
    { headerName: 'Hire Date', field: 'hireDate', minWidth: 130, sortable: true, filter: true,
      valueFormatter: (p) => p.value ? new Date(p.value).toLocaleDateString() : '' },
    { headerName: 'Status', field: 'employmentStatus', width: 120, sortable: true, filter: true,
      cellRenderer: (params: any) => {
        const status = params.value || '';
        let cls = 'bg-secondary';
        if (status === 'Active') cls = 'bg-success';
        else if (status === 'Inactive') cls = 'bg-danger';
        else if (status === 'On Leave') cls = 'bg-warning';
        return `<span class="badge ${cls}">${status}</span>`;
      }
    },
    { headerName: 'Actions', field: 'actions', width: 120, pinned: 'right', sortable: false, filter: false,
      cellRenderer: (params: any) => `
        <div class="d-flex gap-2">
          <button class="btn btn-sm btn-outline-primary" title="View" data-action="view" data-emp-id="${params.data.empId}">
            <i class="bi bi-eye"></i>
          </button>
          <button class="btn btn-sm btn-outline-danger" title="Delete" data-action="delete" data-row-index="${params.rowIndex}">
            <i class="bi bi-trash"></i>
          </button>
        </div>
      `
    }
  ];
  defaultColDef: ColDef = { resizable: true, sortable: true, filter: true };
  gridOptions = {
    pagination: true,
    paginationPageSize: 10,
    domLayout: 'autoHeight',
    suppressRowClickSelection: true,
    rowSelection: 'single',
    animateRows: true,
    onCellClicked: (event: any) => this.onCellClicked(event)
  } as const;

  // create-user-pop-up
 showUserCreationModal = false;
isCreatingUser = false;
newEmployeeId: string | null = null;
newEmployeeCode: string = '';
newEmployeeDetails: any = null;

  // document upload modal state
  showDocumentUploadModal = false;
  uploadDocumentTypeId: string = '';
  uploadDocumentName: string = '';
  uploadSelectedFiles: File[] = [];
  isUploadingDocument = false;
  uploadErrorMessage = '';
  uploadSuccessMessage = '';
  documentTypes: DocumentType[] = [];
isLoadingDocumentTypes = false;

  // API Configuration
  private readonly apiUrl = `${environment.apiUrl}/api/v1/employees`;
  private readonly deptApiUrl = `${environment.apiUrl}/api/v1/departments`;
  private readonly positionApiUrl = `${environment.apiUrl}/api/v1/job-positions`;
  private readonly branchApiUrl = `${environment.apiUrl}/api/v1/branches`;
  private readonly gradeApiUrl = `${environment.apiUrl}/api/v1/job-grades`;
  private readonly orgApiUrl = `${environment.apiUrl}/api/v1/organizations`;
  private readonly shiftApiUrl = `${environment.apiUrl}/api/v1/shifts`;
  private readonly httpOptions = {
    headers: new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    })
  };

  // Profile image upload state
  selectedProfileFile: File | null = null;
  isUploadingProfile = false;
  profileUploadError = '';

  // Mapping dictionaries
  private departmentMap: { [key: string]: string } = {};
  private positionMap: { [key: string]: string } = {};
  private locationMap: { [key: string]: string } = {};

  // =============================================
  // COMPONENT INITIALIZATION
  // =============================================

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute,
    private authService: AuthService
  ) {
    this.initializeForm();
  }
// Enhanced version with error message
private loadDocumentTypes(): void {
  this.isLoadingDocumentTypes = true;
  this.uploadErrorMessage = '';
  
  this.http.get<DocumentType[]>(`${environment.apiUrl}/api/v1/document-types`, this.httpOptions)
    .pipe(
      catchError((error: HttpErrorResponse) => {
        console.error('Error loading document types:', error);
        this.isLoadingDocumentTypes = false;
        this.uploadErrorMessage = 'Failed to load document types. Please try again.';
        return of([]);
      })
    )
    .subscribe({
      next: (types) => {
        // Filter active types and sort alphabetically
        this.documentTypes = types
          .filter(type => type.isActive)
          .sort((a, b) => a.typeName.localeCompare(b.typeName));
        
        this.isLoadingDocumentTypes = false;
        
        // Auto-select first option if only one exists
        if (this.documentTypes.length === 1 && !this.uploadDocumentTypeId) {
          this.uploadDocumentTypeId = this.documentTypes[0].id;
        }
        
        console.log('Loaded document types:', this.documentTypes);
      },
      error: (error) => {
        console.error('Error loading document types:', error);
        this.isLoadingDocumentTypes = false;
        this.uploadErrorMessage = 'Failed to load document types. Please try again.';
      }
    });
}
  ngOnInit(): void {
    this.route.snapshot.paramMap.get('empCode');
      this.loadDocumentTypes(); // Add this line
    this.loadInitialData();
    // Open document upload modal if requested via query params (from add-emp)
    this.route.queryParamMap.subscribe(params => {
      const openDoc = params.get('openDocModal');
      const empId = params.get('empId');
      const empCode = params.get('empCode') || '';
      const firstName = params.get('firstName') || '';
      const lastName = params.get('lastName') || '';
      const email = params.get('email') || '';

      if (openDoc === 'true' && empId) {
        const canUpload = this.canCurrentUserUploadDocument();
        if (canUpload) {
          this.newEmployeeId = empId;
          this.newEmployeeCode = empCode;
          this.newEmployeeDetails = { firstName, lastName, email };
          this.openDocumentUploadModal();
        } else {
          // Fallback: if no permission, proceed to user creation modal
          this.openUserCreationModal(empId, empCode, { firstName, lastName, email });
        }
      }
    });
  }

  // =============================================
  // PROFILE PICTURE UPLOAD (Emp Detail)
  // =============================================

  onProfileFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0] || null;
    this.profileUploadError = '';
    if (!file) {
      this.selectedProfileFile = null;
      return;
    }
    // Basic type/size validation (optional)
    const allowed = ['image/jpeg', 'image/png', 'image/gif'];
    if (!allowed.includes(file.type)) {
      this.profileUploadError = 'Unsupported file type. Use JPEG, PNG, or GIF.';
      this.selectedProfileFile = null;
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.profileUploadError = 'File too large. Max 5MB.';
      this.selectedProfileFile = null;
      return;
    }
    this.selectedProfileFile = file;
  }

  uploadProfilePicture(empId: string): void {
    if (!empId) {
      this.profileUploadError = 'Missing employee ID.';
      return;
    }
    if (!this.selectedProfileFile) {
      this.profileUploadError = 'Please select an image first.';
      return;
    }

    const formData = new FormData();
    formData.append('file', this.selectedProfileFile);

    const headers = new HttpHeaders({
      // Let browser set Content-Type for FormData
      'Accept': 'application/json'
    });

    this.isUploadingProfile = true;
    this.http.post(`${this.apiUrl}/${empId}/profile-picture`, formData, { headers, observe: 'response' })
      .pipe(finalize(() => this.isUploadingProfile = false))
      .subscribe({
        next: (res) => {
          if (res.status >= 200 && res.status < 300) {
            alert('Profile picture uploaded successfully');
            this.selectedProfileFile = null;
          } else {
            this.profileUploadError = 'Failed to upload profile picture.';
          }
        },
        error: (err) => {
          console.error('Profile upload error:', err);
          if (err.status === 415) {
            this.profileUploadError = 'Unsupported media type.';
          } else {
            this.profileUploadError = 'Failed to upload profile picture.';
          }
        }
      });
  }

  private initializeForm(): void {
    this.employeeForm = this.fb.group({
      // Personal Information
      firstName: ['', [Validators.required, Validators.maxLength(50)]],
      middleName: [''],
      lastName: ['', [Validators.required, Validators.maxLength(50)]],
      dateOfBirth: ['', Validators.required],
      gender: ['', Validators.required],
      maritalStatus: ['', Validators.required],
      nationality: ['Bhutanese', Validators.required],
      cidNumber: ['', [Validators.required, Validators.pattern(/^[0-9]+$/)]],
      organization: ['', Validators.required],

      // Employment Information
      hireDate: ['', Validators.required],
      employmentStatus: ['', Validators.required],
      employmentType: ['', Validators.required],
      department: ['', Validators.required],
      position: [null, Validators.required],
      location: ['', Validators.required],
      grade: ['', Validators.required],
      basicSalary: ['', Validators.required],
      maxSalary: ['', Validators.required],

      // Contact Information
      email: ['', [Validators.required, Validators.email]],
      phonePrimary: ['', [Validators.required, Validators.pattern(/^[0-9]+$/)]],

      // Bank Details
      bankName: [''],
      branchName: [''],
      accountNumber: [''],
      accountType: [''],

      // Education
      institutionName: [''],
      degreeName: [''],
      specialization: [''],
      yearOfCompletion: [0],
      educations: this.fb.array([]),
      // Address
      addressType: ['Permanent'],
      addressLine1: [''],
      addressLine2: [''],
      thromde: [''],
      dzongkhag: [''],
      country: ['Bhutan'],

      //shift
      shift: ['', Validators.required],
    });
    this.onNationalityChange();

  }
 get educations(): FormArray {
  return this.employeeForm.get('educations') as FormArray;
}
 addEducation(education?: Qualification): void {
  this.educations.push(this.createEducationFormGroup(education));
}

 

  // Clear main education form
  private clearMainEducationForm(): void {
    this.employeeForm.patchValue({
      institutionName: '',
      degreeName: '',
      specialization: '',
      yearOfCompletion: 0
    });
  }

  // Create education form group
 private createEducationFormGroup(education?: Qualification): FormGroup {
  return this.fb.group({
    qualificationId: [education?.qualificationId || ''],
    institutionName: [education?.institutionName || '', Validators.required],
    degreeName: [education?.degreeName || '', Validators.required],
    specialization: [education?.specialization || ''],
    yearOfCompletion: [education?.yearOfCompletion || null, [Validators.required, Validators.min(1900), Validators.max(new Date().getFullYear())]]
  });
}

  // Remove education entry
  removeEducation(index: number): void {
    this.educations.removeAt(index);
  }
  // =============================================
  // DATA LOADING METHODS
  // =============================================

  /**
   * Initial data loading sequence
   */
  private loadInitialData(): void {
    this.isLoading = true;

    Promise.all([
      this.loadOrganizations(),
      this.loadBranches(),
      this.loadGrades(),
      this.loadShifts()
    ])
      .then(() => {
        if (this.branches.length > 0) {
          this.selectedBranchId = this.branches[0].branchId;
        }
        return this.loadDepartments(this.selectedBranchId);
      })
      .then(() => {
        this.loadEmployees();
        this.loadPositions();
      })
      .catch(() => {
        this.isLoading = false;
      });
  }
  private loadOrganizations(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<any[]>(this.orgApiUrl, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            console.error('Error loading organizations:', error);
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (orgs) => {
            this.organizations = orgs;
            if (orgs.length > 0) {
              this.selectedOrgId = orgs[0].orgId; // Default to first organization
            }
            resolve();
          },
          error: (error) => {
            console.error('Error loading organizations:', error);
            reject(error);
          }
        });
    });
  }
  private loadShifts(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<Shift[]>(this.shiftApiUrl, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            console.error('Error loading shifts:', error);
            this.errorMessage = 'Failed to load shifts. Please try again later.';
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (shifts) => {
            this.shifts = shifts;
            resolve();
          },
          error: (error) => {
            reject(error);
          }
        });
    });
  }
  /**
   * Load branches data
   */
  // private loadBranches(): Promise<void> {
  //   return new Promise((resolve, reject) => {
  //     // Immediately set "All Branches" as default
  //     this.branches = [{
  //       branchId: '',
  //       branchName: 'All Branches',
  //       branchCode: '',
  //       dzongkhag: '',
  //       thromde: '',
  //       operationalStatus: true,
  //       organizationName: ''
  //     }];
  //     this.selectedBranchId = '';

  //     this.http.get<Branch[]>(this.branchApiUrl, this.httpOptions)
  //       .pipe(
  //         catchError(() => {
  //           resolve(); // Still resolve to continue flow
  //           return of([]);
  //         })
  //       )
  //       .subscribe({
  //         next: (branches) => {
  //           // Add loaded branches after the initial "All Branches"
  //           this.branches = [...this.branches, ...branches];

  //           // Build location map
  //           this.locationMap = {};
  //           branches.forEach(branch => {
  //             this.locationMap[branch.branchId] = branch.branchName;
  //           });

  //           resolve();
  //         },
  //         error: (error) => {
  //           reject(error);
  //         }
  //       });
  //   });
  // }

  private loadBranches(): Promise<void> {
    return new Promise((resolve, reject) => {
      // Immediately set "All Branches" as default
      this.branches = [{
        branchId: '',
        branchName: 'All Branches',
        branchCode: '',
        dzongkhag: '',
        thromde: '',
        operationalStatus: true,
        organizationName: ''
      }];
      this.selectedBranchId = '';

      this.http.get<Branch[]>(this.branchApiUrl, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            console.error('Error loading branches:', error);
            resolve(); // Still resolve to continue flow
            return of([]);
          })
        )
        .subscribe({
          next: (branches) => {
            // Add loaded branches after the initial "All Branches"
            this.branches = [...this.branches, ...branches];

            // Build location map and locations array
            this.locationMap = {};
            this.locations = []; // Clear existing locations

            branches.forEach(branch => {
              this.locationMap[branch.branchId] = branch.branchName;
              this.locations.push(branch.branchName); // Add branch name to locations array
            });

            resolve();
          },
          error: (error) => {
            console.error('Error loading branches:', error);
            reject(error);
          }
        });
    });
  }
  // Branch change handler for form add/edit model
  onBranchChangeInForm(): void {
    const selectedBranchName = this.employeeForm.get('location')?.value;
    const selectedBranch = this.branches.find(b => b.branchName === selectedBranchName);

    if (selectedBranch) {
      this.loadDepartments(selectedBranch.branchId).then(() => {
        // Reset department selection when branch changes
        this.employeeForm.get('department')?.setValue('');
      });
    }
  }

  // nationality change handler for the form add
  onNationalityChange(): void {
    const isBhutanese = this.employeeForm.get('nationality')?.value === 'Bhutanese';

    // Get form controls
    const addressLine1 = this.employeeForm.get('addressLine1');
    const addressLine2 = this.employeeForm.get('addressLine2');
    const thromde = this.employeeForm.get('thromde');
    const dzongkhag = this.employeeForm.get('dzongkhag');

    // Clear and reset fields based on nationality
    if (isBhutanese) {
      // Clear Non-Bhutanese fields only if they exist
      if (addressLine2?.value) {
        this.employeeForm.patchValue({ addressLine2: '' });
      }

      // Set validators for Bhutanese fields
      addressLine1?.clearValidators();
      addressLine2?.clearValidators();
      thromde?.clearValidators();
      dzongkhag?.clearValidators();
    } else {
      // Clear Bhutanese fields only if they exist
      if (thromde?.value || dzongkhag?.value) {
        this.employeeForm.patchValue({
          thromde: '',
          dzongkhag: ''
        });
      }

      // Set validators for Non-Bhutanese fields
      addressLine1?.clearValidators();
      addressLine2?.clearValidators();
      thromde?.clearValidators();
      dzongkhag?.clearValidators();
    }

    // Update validity for all affected controls
    addressLine1?.updateValueAndValidity();
    addressLine2?.updateValueAndValidity();
    thromde?.updateValueAndValidity();
    dzongkhag?.updateValueAndValidity();
  }
  /**
   * Load departments for a specific branch
   */
  private loadDepartments(branchId?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      let url = this.deptApiUrl;
      if (branchId) {
        url = `${this.deptApiUrl}/branch/${branchId}`;
      }

      this.http.get<{ success: boolean, message: string, data: Department[] }>(url, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            this.errorMessage = 'Failed to load departments. Please try again later.';
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (response) => {
            if (response.success && response.data) {
              this.formDepartments = response.data;
              this.filteredDepartments = [...response.data];
              this.departmentMap = {};

              this.tabDepartments = [
                'All Employee',
                ...response.data.map(dept => dept.dept_name)
              ];

              response.data.forEach(dept => {
                this.departmentMap[dept.dept_id] = dept.dept_name;
              });
              resolve();
            } else {
              reject(new Error('Invalid department data'));
            }
          },
          error: (error) => {
            reject(error);
          }
        });
    });
  }
  // Add these to your EmployeeDetailComponent class

  hasActiveFilters(): boolean {
    return !!this.selectedBranchId ||
      this.activeTab !== 'All Employee' ||
      !!this.searchQuery;
  }
  /**
     * clear all filters
     */
  clearAllFilters(): void {
    // Reset branch filter
    this.selectedBranchId = '';

    // Reset department filter
    this.activeTab = 'All Employee';

    // Reset search
    this.searchQuery = '';

    // Apply the cleared filters
    this.applyFilters();
  }
  /**
   * Load job positions
   */
  private loadPositions(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<Position[]>(this.positionApiUrl, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            this.errorMessage = 'Failed to load positions. Please try again later.';
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (positions) => {
            this.positions = positions;
            this.filteredPositions = [...positions];
            this.positionMap = {};

            positions.forEach(pos => {
              this.positionMap[pos.positionId] = pos.positionName;
            });
            resolve();
          },
          error: (error) => {
            this.errorMessage = 'Failed to load positions. Please try again later.';
            reject(error);
          }
        });
    });
  }

  /**
   * Load job grades
   */
  private loadGrades(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<Grade[]>(this.gradeApiUrl, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            this.errorMessage = 'Failed to load grades. Please try again later.';
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (grades) => {
            this.grades = grades;
            resolve();
          },
          error: (error) => {
            reject(error);
          }
        });
    });
  }

  /**
   * Load employee data
   */
  private loadEmployees(): void {
    this.isLoading = true;
    this.errorMessage = '';

    const currentUser = this.authService.currentUserValue;
    const isAdmin = currentUser?.roleCode === 'ROLE_ADMIN';
    const isEmployee = currentUser?.roleCode === 'ROLE_EMPLOYEE';
    const isManager = currentUser?.roleCode === 'ROLE_MANAGER';
    const isDeptHead = currentUser?.roleCode === 'ROLE_MANAGER' && currentUser?.isDeptHead;
    const userDeptId = currentUser?.deptID;

    let apiUrl = this.apiUrl;

    if (isEmployee && currentUser?.empId) {
      apiUrl = `${this.apiUrl}/${currentUser.empId}`;
    }
    else if (isDeptHead && userDeptId) {
      // For department heads, we'll load all employees and filter client-side
      apiUrl = this.apiUrl;
    }

    this.http.get<ApiEmployeeResponse[] | ApiEmployeeResponse>(apiUrl, this.httpOptions)
      .pipe(
        catchError((error: HttpErrorResponse) => {
          this.isLoading = false;
          this.handleError(error);
          return throwError(() => error);
        }),
        map(response => {
          // If department head, filter employees by their department
          if (isDeptHead && userDeptId) {
            if (Array.isArray(response)) {
              return response.filter(emp => emp.employee.deptId === userDeptId);
            }
            // Handle single response case if needed
            return response.employee.deptId === userDeptId ? [response] : [];
          }
          return response;
        })
      )
      .subscribe({
        next: (response) => {
          if (isEmployee || (isDeptHead && !Array.isArray(response))) {
            // Handle single employee response
            const singleResponse = response as ApiEmployeeResponse;
            this.employees = [this.mapApiEmployee(singleResponse)];
          } else {
            // Handle array response
            const arrayResponse = response as ApiEmployeeResponse[];
            this.employees = arrayResponse.map(emp => this.mapApiEmployee(emp));
          }

          this.applyFilters();
          this.isLoading = false;
        },
        error: () => this.isLoading = false
      });
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridApi.setGridOption('paginationPageSize', this.itemsPerPage);
  }

  private syncRowData(): void {
    this.rowData = this.filteredEmployees;
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchQuery);
      this.gridApi.refreshCells({ force: true });
    }
  }
  private handleError(error: HttpErrorResponse): void {
    if (error.status === 404) {
      this.errorMessage = 'API endpoint not found. Check if the server is running.';
    } else if (error.status === 0) {
      this.errorMessage = 'Failed to connect to server. Check your network.';
    } else if (error.status === 403) {
      this.errorMessage = 'You do not have permission to access this resource.';
    } else {
      this.errorMessage = 'An unexpected error occurred.';
    }
  }
  // user permission
  canAddEmployee(): boolean {
    return this.authService.hasPermission('EMP_CREATE') ||
      this.authService.currentUserValue?.roleCode === 'ROLE_ADMIN';
  }

  canEditEmployee(): boolean {
    return this.authService.hasPermission('EMP_EDIT') ||
      this.authService.currentUserValue?.roleCode === 'ROLE_ADMIN';
  }

  canDeleteEmployee(): boolean {
    return this.authService.hasPermission('EMP_DELETE') ||
      this.authService.currentUserValue?.roleCode === 'ROLE_ADMIN';
  }

  canExport(): boolean {
    return this.authService.hasPermission('EMP_EXPORT') ||
      this.authService.currentUserValue?.roleCode === 'ROLE_ADMIN';
  }
  /**
 * Map API response to local employee structure
 */
  private mapApiEmployee(apiEmployee: ApiEmployeeResponse): Employee {
    const primaryContact = apiEmployee.contacts?.slice(-1)[0] || {
      email: '', phonePrimary: '', isEmergencyContact: false
    };
    const primaryAddress = apiEmployee.addresses?.slice(-1)[0] || {
      addressType: 'Permanent', addressLine1: '', addressLine2: '',
      thromde: '', dzongkhag: '', country: 'Bhutan', isCurrent: true
    };
    const primaryQualification = apiEmployee.qualifications?.slice(-1)[0] || {
      institutionName: '', degreeName: '', specialization: '', yearOfCompletion: 0
    };
    const primaryBankDetail = apiEmployee.bankDetails?.slice(-1)[0] || {
      bankName: '', branchName: '', accountNumber: '', accountType: ''
    };

    return {
      empId: apiEmployee.employee.empId,
      empCode: apiEmployee.employee.empCode,
      firstName: apiEmployee.employee.firstName,
      middleName: apiEmployee.employee.middleName || undefined,
      lastName: apiEmployee.employee.lastName,
      dateOfBirth: apiEmployee.employee.dateOfBirth,
      gender: apiEmployee.employee.gender,
      maritalStatus: apiEmployee.employee.maritalStatus || 'Single',
      nationality: apiEmployee.employee.nationality,
      cidNumber: apiEmployee.employee.cidNumber,
      hireDate: apiEmployee.employee.hireDate,
      employmentStatus: apiEmployee.employee.employmentStatus,
      employmentType: apiEmployee.employee.employmentType,
      email: primaryContact.email,
      deptId: apiEmployee.employee.deptId,
      department: this.getDepartmentName(apiEmployee.employee.deptId),
      positionId: apiEmployee.employee.positionId,
      positionName: this.getPositionName(apiEmployee.employee.positionId),
      location: this.getLocationName(apiEmployee.employee.branchId),
      orgId: apiEmployee.employee.orgId,
      branchId: apiEmployee.employee.branchId,
      shiftId: apiEmployee.employee.shiftId,
      gradeId: apiEmployee.employee.gradeId,
      basicSalary: apiEmployee.employee.basicSalary,
      maxSalary: apiEmployee.employee.maxSalary,
      contacts: [primaryContact],
      addresses: [primaryAddress],
      qualifications: [primaryQualification],
      bankDetails: [primaryBankDetail]
    };
  }

  // =============================================
  // UI INTERACTION METHODS
  // =============================================

  /**
   * View tab management
   */
  setActiveTab(tabId: string): void {
    this.activeViewTab = tabId;
  }

  isTabActive(tabId: string): boolean {
    return this.activeViewTab === tabId;
  }

  /**
   * Open/close modal methods
   */
  closeViewModal(): void {
    this.showViewModal = false;
  }

  // =============================================
  // FORM HANDLING METHODS
  // =============================================

  /**
   * Handle branch selection change
   */
  onBranchChange(): void {
    this.currentPage = 1;
    this.loadDepartments(this.selectedBranchId).then(() => {
      this.applyFilters();
    });
  }
  onOrganizationChange(): void {
    const orgId = this.employeeForm.get('organization')?.value;
    if (orgId) {
      this.selectedOrgId = orgId;
      // You might want to reload branches when organization changes
      this.loadBranches();
    }
  }
  /**
   * Handle department selection change
   */
  onDepartmentChange(): void {
    const positionControl = this.employeeForm.get('position');
    positionControl?.enable();

    if (this.positions.length > 0 && !positionControl?.value) {
      positionControl?.setValue(this.positions[0].positionId);
    }
  }

  /**
   * Handle position selection change
   */
  onPositionChange(): void {
    const selectedPositionId = this.employeeForm.get('position')?.value;
    console.log('Position changed to:', selectedPositionId);
  }

  /**
   * Handle grade selection change
   */
  onGradeChange(event: Event): void {
    const gradeId = (event.target as HTMLSelectElement).value;
    if (gradeId) {
      this.selectedGrade = this.grades.find(g => g.gradeId === gradeId) || null;
      if (this.selectedGrade) {
        this.fetchSalaryStructure(gradeId);
      }
    } else {
      this.selectedGrade = null;
      this.salaryStructure = null;
      this.employeeForm.patchValue({
        basicSalary: '',
        maxSalary: ''
      });
    }
  }

  /**
   * Fetch salary structure for selected grade
   */
  private fetchSalaryStructure(gradeId: string): void {
    this.http.get<SalaryStructure>(`${this.gradeApiUrl}/${gradeId}/with-salary-structure`, this.httpOptions)
      .pipe(
        catchError((error: HttpErrorResponse) => {
          console.error('Failed to load salary structure:', error);
          this.errorMessage = 'Failed to load salary details.';
          return throwError(() => error);
        })
      )
      .subscribe({
        next: (structure) => {
          this.salaryStructure = structure;
          this.employeeForm.patchValue({
            basicSalary: structure.minSalary,
            maxSalary: structure.maxSalary
          });
        },
        error: (error) => {
          console.error('Error loading salary structure:', error);
        }
      });
  }

  /**
   * Set form values for editing an employee
   */
  private setFormValues(emp: Employee, deptId: string): void {
    const primaryContact = emp.contacts?.[0] || {
      email: '',
      phonePrimary: '',
      isEmergencyContact: false
    };

    const primaryBank = emp.bankDetails?.[0] || {
      bankName: '',
      branchName: '',
      accountNumber: '',
      accountType: ''
    };

    const highestQualification = emp.qualifications?.[0] || {
      institutionName: '',
      degreeName: '',
      specialization: '',
      yearOfCompletion: 0
    };

    const currentAddress: Address = emp.addresses?.find(a => a.isCurrent) || emp.addresses?.[0] || {
      addressType: 'Permanent',
      addressLine1: '',
      addressLine2: '',
      thromde: '',
      dzongkhag: '',
      country: 'Bhutan',
      isCurrent: false
    };

    this.employeeForm.patchValue({
      empCode: emp.empCode,
      firstName: emp.firstName,
      middleName: emp.middleName,
      lastName: emp.lastName,
      dateOfBirth: this.formatDateForInput(emp.dateOfBirth),
      gender: emp.gender,
      maritalStatus: emp.maritalStatus,
      nationality: emp.nationality || 'Bhutanese',
      cidNumber: emp.cidNumber,
      organization: emp.orgId || this.selectedOrgId,
      hireDate: this.formatDateForInput(emp.hireDate),
      employmentStatus: emp.employmentStatus,
      employmentType: emp.employmentType || '',
      email: primaryContact.email,
      department: deptId || '',
      position: emp.positionId || null,
      location: emp.location,
      phonePrimary: primaryContact.phonePrimary,
      shift: emp.shiftId || '',
      grade: emp.gradeId || '',
      basicSalary: emp.basicSalary || '',
      maxSalary: emp.maxSalary || '',
      bankName: primaryBank.bankName,
      branchName: primaryBank.branchName,
      accountNumber: primaryBank.accountNumber,
      accountType: primaryBank.accountType,
      institutionName: highestQualification.institutionName,
      degreeName: highestQualification.degreeName,
      specialization: highestQualification.specialization,
      yearOfCompletion: highestQualification.yearOfCompletion || 0,
      addressType: currentAddress.addressType,
      addressLine1: currentAddress.addressLine1,
      addressLine2: currentAddress.addressLine2,
      thromde: currentAddress.thromde,
      dzongkhag: currentAddress.dzongkhag

    });
    this.onNationalityChange();
    if (emp.gradeId) {
      this.fetchSalaryStructure(emp.gradeId);
    }
    while (this.educations.length) {
      this.educations.removeAt(0);
    }
    if (emp.qualifications && emp.qualifications.length > 0) {
      // Set first qualification in main form
      const [firstQualification, ...additionalQualifications] = emp.qualifications;

      this.employeeForm.patchValue({
        institutionName: firstQualification.institutionName,
        degreeName: firstQualification.degreeName,
        specialization: firstQualification.specialization,
        yearOfCompletion: firstQualification.yearOfCompletion
      });

      // Add remaining qualifications to educations array
      additionalQualifications.forEach(qual => {
        this.educations.push(this.createEducationFormGroup(qual));
      });
    }
  }

  // =============================================
  // EMPLOYEE CRUD OPERATIONS
  // =============================================


private createUserAccount(empId: string): Observable<any> {
  if (!empId) {
    const errorMsg = 'Missing employee ID for user account creation';
    console.error('User account creation failed:', errorMsg);
    return throwError(() => new Error(errorMsg));
  }

  console.log('Creating user account for employee ID:', empId);

  // No payload needed - backend will fetch details from database
  return this.http.post(
    `${environment.apiUrl}/api/auth/user-accounts/create/${empId}`, 
    null, // No payload required
    { 
      headers: this.httpOptions.headers,
      observe: 'response',
      responseType: 'text'
    }
  ).pipe(
    tap(response => {
      console.log('User account creation API response:', response);
      console.log('Response status:', response.status);
      console.log('Response body:', response.body);
    }),
    
    // Map the response to a standardized format
    map(response => {
      // Check if status is successful (200-299)
      if (response.status >= 200 && response.status < 300) {
        return {
          success: true,
          status: response.status,
          message: response.body || 'User account created successfully',
          data: response.body
        };
      }
      
      // If status is not in 200-299 range, throw error
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }),
    
    // Handle specific error cases
    catchError(error => {
      console.error('User account creation error:', {
        error: error,
        status: error.status,
        statusText: error.statusText,
        url: error.url,
        headers: error.headers,
        errorResponse: error.error
      });
      
      // Check if this is a 200 status that was incorrectly treated as error
      if (error.status === 200 && error.statusText === 'OK') {
        return of({
          success: true,
          status: error.status,
          message: 'User account created successfully (recovered from parsing error)',
          recoveredFromError: true
        });
      }
      
      // Handle specific HTTP error codes
      let userFriendlyMessage = 'Failed to create user account.';
      
      switch (error.status) {
        case 400:
          userFriendlyMessage = 'Bad request. Please check if the employee data is valid.';
          break;
        case 409:
          userFriendlyMessage = 'User account already exists for this employee.';
          break;
        case 404:
          userFriendlyMessage = 'User creation endpoint not found. Please contact administrator.';
          break;
        case 500:
          userFriendlyMessage = 'Server error occurred while creating user account.';
          break;
        case 0:
          userFriendlyMessage = 'Network error: Could not connect to server.';
          break;
      }
      
      // Return a standardized error response
      return throwError(() => ({
        success: false,
        status: error.status,
        message: userFriendlyMessage,
        technicalMessage: error.message,
        error: error.error
      }));
    })
  );
}


private openUserCreationModal(empId: string, empCode: string, details: any): void {
  console.log('Opening user creation modal with details:', { empId, empCode, details });
  
  this.newEmployeeId = empId;
  this.newEmployeeCode = empCode;
  this.newEmployeeDetails = details;
  
  // Use setTimeout to ensure the modal shows after the current execution cycle
  setTimeout(() => {
    this.showUserCreationModal = true;
    console.log('Modal should be visible now. showUserCreationModal =', this.showUserCreationModal);
  }, 100);
}

closeUserCreationModal(): void {
  console.log('Closing user creation modal');
  this.showUserCreationModal = false;
  this.isCreatingUser = false;
  this.newEmployeeId = null;
  this.newEmployeeCode = '';
  this.newEmployeeDetails = null;
}

confirmUserCreation(): void {
  if (!this.newEmployeeId) {
    console.error('No employee ID found for user creation');
    alert('No employee ID found for user creation.');
    return;
  }
  
  console.log('Starting user account creation for employee ID:', this.newEmployeeId);
  this.isCreatingUser = true;
  
  this.createUserAccount(this.newEmployeeId).subscribe({
    next: (response: any) => {
      console.log('User account creation response:', response);
      this.isCreatingUser = false;
      this.closeUserCreationModal();
      
      if (response.success) {
        alert(`User account created successfully! ${response.message || ''}`);
      } else {
        alert(`User account creation completed with status: ${response.message || 'Unknown status'}`);
      }
    },
    error: (error) => {
      console.error('User account creation failed:', error);
      this.isCreatingUser = false;
      
      const errorMessage = error.message || 'Failed to create user account.';
      alert(`${errorMessage} You can create the user account manually later.`);
      
      // Don't close modal on error - let user decide
    }
  });
}
declineUserCreation(): void {
  console.log('User declined user account creation');
  this.closeUserCreationModal();
  alert('Employee saved successfully. You can create a user account later from the user management section.');
}
  /**
   * Delete an employee
   */
  deleteEmployee(index: number): void {
    const emp = this.filteredEmployees[index];
    if (!emp || !emp.empId) return;

    if (confirm(`Are you sure you want to delete employee ${emp.empCode}?`)) {
      this.http.delete(`${this.apiUrl}/${emp.empId}`, this.httpOptions)
        .pipe(
          catchError(error => {
            this.errorMessage = this.extractErrorMessage(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: () => {
            this.employees = this.employees.filter(e => e.empId !== emp.empId);
            this.applyFilters();
          },
          error: (error) => {
            console.error('Delete error:', error);
          }
        });
    }
  }

  // =============================================
  // DOCUMENT UPLOAD MODAL LOGIC
  // =============================================

  private canCurrentUserUploadDocument(): boolean {
    const roleName = this.authService.currentUserValue?.roleName || '';
    const upper = roleName.toUpperCase();
    return upper.includes('ADMIN') || upper.includes('HR');
  }

  openDocumentUploadModal(): void {
  this.uploadErrorMessage = '';
  this.uploadSuccessMessage = '';
  this.uploadSelectedFiles = [];
  this.uploadDocumentTypeId = '';
  this.uploadDocumentName = '';
  
  // Load document types when modal opens
  this.loadDocumentTypes();
  
  setTimeout(() => {
    this.showDocumentUploadModal = true;
  }, 0);
}

  closeDocumentUploadModal(openUserModalAfter: boolean): void {
    this.showDocumentUploadModal = false;
    if (openUserModalAfter && this.newEmployeeId) {
      this.openUserCreationModal(this.newEmployeeId, this.newEmployeeCode, this.newEmployeeDetails || {});
    }
  }

  onUploadFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input?.files ? Array.from(input.files) : [];
    this.uploadSelectedFiles = [...this.uploadSelectedFiles, ...files];
  }

  removeSelectedUploadFile(index: number): void {
    if (index >= 0 && index < this.uploadSelectedFiles.length) {
      this.uploadSelectedFiles.splice(index, 1);
    }
  }

submitDocumentUpload(): void {
  this.uploadErrorMessage = '';
  this.uploadSuccessMessage = '';

  // Validation
  if (!this.newEmployeeId) {
    this.uploadErrorMessage = 'Missing employee ID.';
    return;
  }
  if (!this.uploadDocumentTypeId) {
    this.uploadErrorMessage = 'Please select a document type.';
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
        this.closeDocumentUploadModal(true);
      }, 1500);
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
    formData.append('documentOwnerId', this.newEmployeeId);
    
    if (this.uploadDocumentName) {
      formData.append('documentName', this.uploadDocumentName);
    }

    console.log('Uploading file:', file.name);
    console.log('Document Type ID:', this.uploadDocumentTypeId);
    console.log('Employee ID:', this.newEmployeeId);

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
// Add this to your component
private allowedFileExtensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png', 'gif', 'txt'];

validateFileType(file: File): boolean {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  return this.allowedFileExtensions.includes(extension);
}
  /**
   * View employee details
   */
  viewEmployee(empId: string) {
    this.router.navigate(['view', empId], { relativeTo: this.route });
  }

  // =============================================
  // FILTERING & PAGINATION
  // =============================================

  /**
   * Apply filters to employee list
   */
  applyFilters(): void {
    const search = this.searchQuery.toLowerCase().trim();
    const currentUser = this.authService.currentUserValue;
  
    // If user is department head, force filter by their department
    const isDeptHead = currentUser?.roleCode === 'ROLE_MANAGER' && currentUser?.isDeptHead;
    const forceDeptFilter = isDeptHead ? currentUser?.deptID : null;
  
    const filtered = this.employees.filter(emp => {
      // Department filter - enforce for department heads
      const matchesDept = forceDeptFilter
        ? emp.deptId === forceDeptFilter
        : this.activeTab === 'All Employee' || emp.department === this.activeTab;
  
      // Branch filter
      const matchesBranch = this.selectedBranchId === '' ||
        emp.branchId === this.selectedBranchId;
  
      // Early exit if either filter fails
      if (!matchesDept || !matchesBranch) return false;
  
      // Only perform search if needed
      if (!search) return true;
  
      return (
        (emp.empCode?.toLowerCase().includes(search)) ||
        (emp.firstName?.toLowerCase().includes(search)) ||
        (emp.lastName?.toLowerCase().includes(search)) ||
        (emp.email?.toLowerCase().includes(search)) ||
        (emp.positionName?.toLowerCase().includes(search))
      );
    });
  
    // Apply default sorting - NEW CODE
    const sorted = this.applyDefaultSorting(filtered);
    
    this.totalItems = sorted.length;
    this.filteredEmployees = sorted; // Use sorted array instead of filtered
    this.syncRowData();
  }
  
  // Add this new method to your component
  private applyDefaultSorting(employees: Employee[]): Employee[] {
    // Sort by employee code (ascending)
    return [...employees].sort((a, b) => {
      if (!a.empCode && !b.empCode) return 0;
      if (!a.empCode) return 1;
      if (!b.empCode) return -1;
      
      return a.empCode.localeCompare(b.empCode);
    });
  }
  /**
   * Select department tab
   */
  selectTab(dept: string): void {
    this.activeTab = dept;
    this.currentPage = 1;
    this.applyFilters();
  }

  /**
   * Pagination methods
   */
  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages()) return;
    this.currentPage = page;
    this.applyFilters();
  }

  totalPages(): number {
    return Math.ceil(this.totalItems / this.itemsPerPage);
  }

  getPages(): number[] {
    return [];
  }

  onItemsPerPageChange(): void {
    this.currentPage = 1;
    if (this.gridApi) {
      this.gridApi.setGridOption('paginationPageSize', this.itemsPerPage);
    }
    this.applyFilters();
  }

  // =============================================
  // UTILITY METHODS
  // =============================================

  /**
   * Get department name from ID
   */
  private getDepartmentName(deptId: string): string {
    const dept = this.formDepartments.find(d => d.dept_id === deptId);
    return dept?.dept_name || 'Not specified';
  }

  /**
   * Get position name from ID
   */
  private getPositionName(positionId: string): string {
    const position = this.positions.find(p => p.positionId === positionId);
    return position?.positionName || 'Not specified';
  }

  /**
   * Get location name from branch ID
   */
  private getLocationName(branchId: string): string {
    const branch = this.branches.find(b => b.branchId === branchId);
    return branch?.branchName || 'Not specified';
  }

  /**
   * Get branch ID from location name
   */
  private getBranchId(locationName: string): string {
    if (!locationName) {
      console.error('Location name is empty');
      return '';
    }

    const branch = this.branches.find(b =>
      b.branchName.trim().toLowerCase() === locationName.trim().toLowerCase()
    );

    if (!branch) {
      console.error('Branch not found for location:', locationName);
      console.log('Available branches:', this.branches.map(b => b.branchName));
      throw new Error(`Branch not found for location: ${locationName}`);
    }

    return branch.branchId;
  }

  /**
   * Format date for display in input fields
   */
  private formatDateForInput(dateString: string): string {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return '';
      return date.toISOString().split('T')[0];
    } catch (e) {
      console.error('Date formatting error:', e);
      return '';
    }
  }

  /**
   * Format date for API requests
   */
  private formatDateForAPI(date: Date | string): string {
    try {
      const d = date ? new Date(date) : new Date();
      if (isNaN(d.getTime())) throw new Error('Invalid date');
      return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
    } catch (e) {
      console.error('Date formatting error:', e);
      return ''; // or handle differently
    }
  }

  /**
   * Extract error message from HTTP response
   */
  private extractErrorMessage(error: any): string {
    if (!error) return 'An unknown error occurred';

    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Network error: Could not connect to server';
      }
      if (error.status === 404) {
        return 'The requested resource was not found';
      }

      try {
        const serverError = error.error;
        if (serverError?.message) {
          return serverError.message;
        }
        if (typeof serverError === 'string') {
          return serverError;
        }
      } catch (e) {
        console.error('Error parsing error response:', e);
      }

      return `Server error: ${error.status} ${error.statusText}`;
    }

    return error.message || 'An unknown error occurred';
  }

  // =============================================
  // EXPORT & UI HELPERS
  // =============================================

  /**
   * Export employee data to CSV
   */
  exportToCSV(): void {
    const headers = [
      'Employee Code', 'First Name', 'Middle Name', 'Last Name', 'Date of Birth', 'Gender',
      'Marital Status', 'Nationality', 'CID Number',
      'Hire Date', 'Employment Status', 'Employment Type', 'Email', 'Department', 'Position', 'Location',
      'Bank Name', 'Branch Name', 'Account Number', 'Account Type',
      'Institution Name', 'Degree Name', 'Specialization', 'Year of Completion',
      'Thromde', 'Dzongkhag', 'Country', 'Phone Number', 'Emergency Contact'
    ];

    const rows = this.filteredEmployees.map(emp => {
      const primaryContact: Contact = emp.contacts?.[0] || {
        contactType: 'Email',
        email: '',
        phonePrimary: '',
        isEmergencyContact: false
      };

      const primaryBank: BankDetail = emp.bankDetails?.[0] || {
        bankName: '',
        branchName: '',
        accountNumber: '',
        accountType: ''
      };

      const highestQualification: Qualification = emp.qualifications?.[0] || {
        institutionName: '',
        degreeName: '',
        specialization: '',
        yearOfCompletion: 0
      };

      const currentAddress: Address = emp.addresses?.find(a => a.isCurrent) || emp.addresses?.[0] || {
        addressType: 'Permanent',
        addressLine1: '',
        addressLine2: '',
        thromde: '',
        dzongkhag: '',
        country: 'Bhutan',
        isCurrent: false
      };

      return [
        emp.empCode ?? '',
        emp.firstName ?? '',
        emp.middleName ?? '',
        emp.lastName ?? '',
        emp.dateOfBirth ? new Date(emp.dateOfBirth).toLocaleDateString() : '',
        emp.gender ?? '',
        emp.maritalStatus ?? '',
        emp.nationality ?? '',
        emp.cidNumber ?? '',
        emp.hireDate ? new Date(emp.hireDate).toLocaleDateString() : '',
        emp.employmentStatus ?? '',
        emp.employmentType ?? '',
        emp.email ?? '',
        emp.department ?? '',
        emp.positionName ?? '',
        emp.location ?? '',
        primaryBank.bankName ?? '',
        primaryBank.branchName ?? '',
        primaryBank.accountNumber ?? '',
        primaryBank.accountType ?? '',
        highestQualification.institutionName ?? '',
        highestQualification.degreeName ?? '',
        highestQualification.specialization ?? '',
        highestQualification.yearOfCompletion ?? '',
        currentAddress.thromde ?? '',
        currentAddress.dzongkhag ?? '',
        currentAddress.country ?? '',
        primaryContact.phonePrimary ?? '',
        primaryContact.isEmergencyContact ? 'Yes' : 'No'
      ];
    });

    let csvContent = headers.join(',') + '\n';
    rows.forEach(row => {
      csvContent += row.map(field => `"${field.toString().replace(/"/g, '""')}"`).join(',') + '\n';
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `employees_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  /**
   * Get CSS class for department badge
   */
  getDeptBadgeClass(department: string): string {
    const classes: Record<string, string> = {
      'E_centric': 'emp-dept-e-centric',
      'Content Division': 'emp-dept-content-division',
      'CSO': 'emp-dept-cso',
      'HR': 'emp-dept-hr',
      'Marketing': 'emp-dept-marketing',
      'Finance': 'emp-dept-finance',
      'Management and Accounts': 'emp-dept-management-accounts',
      'SMD': 'emp-dept-smd',
      'IT': 'emp-dept-it',
      'Operations': 'emp-dept-operations',
      'TSSD': 'emp-dept-sales',
      'Customer Support': 'emp-dept-customer-support'
    };
    return classes[department] || 'emp-dept-default';
  }

  navigateToAddEmployee(): void {
    this.router.navigate(['/add-emp']);
  }

  onCellClicked(event: any): void {
    const target = event.event?.target as HTMLElement;
    const clicked = target?.closest('[data-action]') as HTMLElement | null;
    if (!clicked) return;
    const action = clicked.getAttribute('data-action');
    if (action === 'view') {
      const empId = clicked.getAttribute('data-emp-id');
      if (empId) this.viewEmployee(empId);
    } else if (action === 'delete') {
      const rowIndexAttr = clicked.getAttribute('data-row-index');
      const rowIndex = rowIndexAttr ? parseInt(rowIndexAttr, 10) : -1;
      if (rowIndex >= 0) this.deleteEmployee(rowIndex);
    }
  }
}