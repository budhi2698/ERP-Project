import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormArray, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { HttpClient, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import Swal from 'sweetalert2';
import { environment } from 'src/environments/environment';
import { catchError, throwError, map, Observable, of } from 'rxjs';
import { Router, ActivatedRoute } from '@angular/router';

// [Interface definitions remain the same - keeping them for completeness]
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

interface Qualification {
  qualificationId?: string;
  qualificationType: string;
  schoolName?: string;
  institutionName?: string;
  degreeName?: string;
  specialization?: string;
  yearOfCompletion: number;
  certificateNumber?: string;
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
    profileImg?: string; // Add this line
    profileImage?: string; // Alternative field name
    mainQualificationId?: string; // Add this line to employee interface
  };
  contacts: any[];
  addresses: any[];
  qualifications: any[];
  bankDetails: any[];
  history: any[];
  mainQualificationId?: string; // Add this line
}

@Component({
  selector: 'app-add-emp',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './add-emp.component.html',
  styleUrls: ['./add-emp.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush // Add this line
})
export class AddEmpComponent implements OnInit {
  // [All component properties remain the same as in the original code]
  employeeForm: FormGroup;
  activeTab = 'basic';
  tabOrder: string[] = ['basic', 'contact-address', 'employment', 'banking-payroll', 'previous-employment'];
  
  isLoading = false;
  isSaving = false;
  errorMessage = '';
  isEditMode: boolean = false;
  isSweetAlertActive: boolean = false;

  showSchoolFields: boolean = false;
  showUniversityFields: boolean = false;

  private tabControlMap: { [key: string]: string[] } = {
    'basic': ['nationality', 'cidNumber', 'firstName', 'middleName', 'lastName', 'dateOfBirth', 'gender', 'maritalStatus', 'organization', 'educationLevel', 'schoolName', 'institutionName', 'degreeName', 'specialization', 'yearOfCompletion', 'mainQualificationId', 'certificateNumber'],
    'contact-address': ['email', 'phonePrimary', 'addressType', 'addressLine1', 'addressLine2', 'thromde', 'dzongkhag', 'country', 'addressId', 'postalCode', 'proofDocumentType'],
    'employment': ['hireDate', 'employmentType', 'department', 'position', 'location', 'grade', 'shift', 'employmentStatus'],
    'banking-payroll': ['bankName', 'accountNumber', 'accountType', 'bankDetailId', 'ifscCode', 'accountHolderName'],
    'previous-employment': ['previousEmployments'],
  };

  grades: Grade[] = [];
  selectedGrade: Grade | null = null;
  salaryStructure: SalaryStructure | null = null;
  formDepartments: Department[] = [];
  positions: Position[] = [];
  filteredPositions: Position[] = [];
  branches: Branch[] = [];
  organizations: any[] = [];
  shifts: Shift[] = [];
  selectedOrgId: string = '';
  employeeId: string | null = null;
  currentEmployee: ApiEmployeeResponse['employee'] | null = null;

  showUserCreationModal = false;
  isCreatingUser = false;
  newEmployeeId: string | null = null;
  newEmployeeCode: string = '';
  newEmployeeDetails: any = null;

  selectedFiles: File[] = [];
  profileImageUrl: string | null = null;
  previousEmployments: FormArray;

  // Profile upload state
  showProfileUploadModal = false;
  selectedProfileImage: File | null = null;
  profileImagePreview: string | ArrayBuffer | null = null;
  isUploadingProfile = false;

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

  dzongkhags: string[] = [
    'Bumthang', 'Chhukha', 'Dagana', 'Gasa', 'Haa', 'Lhuntse', 'Mongar', 'Paro',
    'Pemagatshel', 'Punakha', 'Samdrup Jongkhar', 'Samtse', 'Sarpang', 'Thimphu',
    'Trashigang', 'Trashiyangtse', 'Trongsa', 'Tsirang', 'Wangdue Phodrang', 'Zhemgang'
  ];
  filteredDzongkhags: string[] = [];
  showDzongkhagDropdown: boolean = false;

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef // Inject ChangeDetectorRef
  ) {
    this.initializeForm();
    this.previousEmployments = this.fb.array([]);
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      const employeeId = params.get('empId');
      if (employeeId) {
        this.isEditMode = true;
        this.employeeId = employeeId;
      }
      this.loadInitialData().then(() => {
        if (this.isEditMode && this.employeeId) {
          this.loadEmployeeData(this.employeeId);
          this.employeeForm.get('empCode')?.disable();
        } else {
          this.loadNextEmpCode();
          this.employeeForm.get('empCode')?.enable();
        }
        this.onEducationLevelChange(); // Ensure primary education fields are updated after form population
        this.cdr.markForCheck(); // Mark for check after initial data load
      });
    });
    this.filteredDzongkhags = [...this.dzongkhags];
  }

  // [All initialization and data loading methods remain the same]
  private initializeForm(): void {
    this.employeeForm = this.fb.group({
      empCode: [{ value: '', disabled: this.isEditMode }],
      empId: [''],
      nationality: ['Bhutanese', Validators.required],
      cidNumber: ['', [Validators.required, Validators.pattern(/^[0-9]+$/)]],
      firstName: ['', [Validators.required, Validators.maxLength(50)]],
      middleName: [''],
      lastName: ['', [Validators.required, Validators.maxLength(50)]],
      dateOfBirth: ['', Validators.required],
      gender: ['', Validators.required],
      maritalStatus: ['', Validators.required],
      organization: ['', Validators.required],
      hireDate: ['', Validators.required],
      employmentType: ['', Validators.required],
      department: ['', Validators.required],
      position: [null, Validators.required],
      location: ['', Validators.required],
      grade: [''],
      shift: [''],
      employmentStatus: ['Active', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      emailSecondary: ['', Validators.email],
      phonePrimary: ['', [Validators.required, Validators.pattern(/^[0-9]+$/)]],
      phoneSecondary: ['', Validators.pattern(/^[0-9]+$/)],
      contactId: [''],
      bankName: [''],
      accountNumber: [''],
      accountType: [''],
      bankDetailId: [''],
      ifscCode: [''],
      accountHolderName: [''],
      educationLevel: ['', Validators.required],
      schoolName: [''],
      courseName: [''],
      institutionName: [''],
      degreeName: [''],
      specialization: [''],
      yearOfCompletion: [null, [Validators.required, Validators.min(1900), Validators.max(new Date().getFullYear())]],
      educations: this.fb.array([]),
      mainQualificationId: [''],
      certificateNumber: [''],
      addressType: ['Permanent'],
      addressLine1: [''],
      addressLine2: [''],
      thromde: [''],
      dzongkhag: [''],
      country: ['Bhutan'],
      profileImage: [''], // Add this line for profile image
    });

    this.employeeForm.addControl('addressId', this.fb.control(''));
    this.employeeForm.addControl('postalCode', this.fb.control(''));
    this.employeeForm.addControl('proofDocumentType', this.fb.control(''));
    this.employeeForm.addControl('reasonCode', this.fb.control(''));
    this.employeeForm.addControl('approvalReference', this.fb.control(''));
    this.employeeForm.addControl('processedBy', this.fb.control(''));
    
    this.onNationalityChange();
    // Removed onEducationLevelChange call
  }

  // Profile upload methods
  private openProfileUploadModal(empId: string, empCode: string, details: any): void {
    this.newEmployeeId = empId;
    this.newEmployeeCode = empCode;
    this.newEmployeeDetails = details;
    
    setTimeout(() => {
      this.showProfileUploadModal = true;
      this.cdr.markForCheck(); // Mark for check after showing modal
    }, 100);
  }

  closeProfileUploadModal(): void {
    this.showProfileUploadModal = false;
    this.selectedProfileImage = null;
    this.profileImagePreview = null;
    this.isUploadingProfile = false;
    this.cdr.markForCheck(); // Mark for check after closing modal
  }

  skipProfileUpload(): void {
    this.closeProfileUploadModal();
    this.openUserCreationModal(this.newEmployeeId!, this.newEmployeeCode, this.newEmployeeDetails);
    this.cdr.markForCheck(); // Mark for check after skipping upload
  }

  triggerProfileInput(): void {
    const fileInput = document.querySelector('input[type="file"][accept="image/*"]') as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
  }

  onProfileImageSelected(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      const file = target.files[0];
      
      // Validate file type
      const validTypes = ['image/jpeg', 'image/png', 'image/gif'];
      if (!validTypes.includes(file.type)) {
        this.errorMessage = 'Please select a valid image file (JPG, PNG, or GIF)';
        this.cdr.markForCheck(); // Mark for check on error
        return;
      }
      
      // Validate file size (2MB max)
      if (file.size > 2 * 1024 * 1024) {
        this.errorMessage = 'Image size must be less than 2MB';
        this.cdr.markForCheck(); // Mark for check on error
        return;
      }
      
      this.selectedProfileImage = file;
      this.errorMessage = '';
      
      // Create preview
      const reader = new FileReader();
      reader.onload = () => {
        this.profileImagePreview = reader.result;
        this.cdr.markForCheck(); // Mark for check after preview loads
      };
      reader.readAsDataURL(file);
      this.cdr.markForCheck(); // Mark for check after file selection
    }
  }

  removeProfileImage(): void {
    this.selectedProfileImage = null;
    this.profileImagePreview = null;
    this.cdr.markForCheck(); // Mark for check after removing image
  }

  uploadProfileImage(): void {
    if (!this.selectedProfileImage || !this.newEmployeeId) {
      return;
    }
    
    this.isUploadingProfile = true;
    this.cdr.markForCheck(); // Mark for check when starting upload
    
    const formData = new FormData();
    formData.append('file', this.selectedProfileImage);
    
    this.http.post(
      `${this.apiUrl}/${this.newEmployeeId}/profile-picture`,
      formData,
      {
        // Add observe: 'response' to get full response details
        observe: 'response'
      }
    ).pipe(
      catchError((error: HttpErrorResponse) => {
        let errorMessage = 'Failed to upload profile picture. Please try again.';
        if (error.error) {
          try {
            const errorObj = typeof error.error === 'string' ? JSON.parse(error.error) : error.error;
            errorMessage = errorObj.message || errorObj.error || errorMessage;
          } catch (e) {
            errorMessage = typeof error.error === 'string' ? error.error : errorMessage;
          }
        }
        this.errorMessage = errorMessage;
        this.isUploadingProfile = false;
        this.cdr.markForCheck(); // Mark for check on upload error
        return throwError(() => error);
      })
    ).subscribe({
      next: (response: any) => {
        this.isUploadingProfile = false;
        this.closeProfileUploadModal();
        this.cdr.markForCheck(); // Mark for check on upload success
        
        // Show success message
        Swal.fire({
          title: 'Success!',
          text: 'Profile picture uploaded successfully!',
          icon: 'success',
          confirmButtonText: 'OK',
          confirmButtonColor: '#0d6efd'
        });
        
        // Proceed to user creation
        this.openUserCreationModal(this.newEmployeeId!, this.newEmployeeCode, this.newEmployeeDetails);
      },
      error: (error) => {
        this.isUploadingProfile = false;
        this.cdr.markForCheck(); // Mark for check on upload error
        Swal.fire({
          title: 'Upload Failed',
          text: this.errorMessage || 'Failed to upload profile picture. You can try again later from the employee details page.',
          icon: 'error',
          confirmButtonText: 'Continue Anyway',
          confirmButtonColor: '#0d6efd'
        }).then(() => {
          this.closeProfileUploadModal();
          this.openUserCreationModal(this.newEmployeeId!, this.newEmployeeCode, this.newEmployeeDetails);
        });
      }
    });
  }

  // [All other methods remain the same until formatDateForAPI]

  // CRITICAL FIX: Updated date formatting methods
  private formatDateForAPI(date: Date | string): string {
    try {
      const d = date ? new Date(date) : new Date();
      if (isNaN(d.getTime())) throw new Error('Invalid date');
      const year = d.getFullYear();
      const month = (d.getMonth() + 1).toString().padStart(2, '0');
      const day = d.getDate().toString().padStart(2, '0');
      
      return `${year}-${month}-${day}`;
    } catch (e) {
      // No console.error needed for date formatting error, handled by returning empty string
      return '';
    }
  }

  saveEmployee(): void {
    if (this.employeeForm.invalid) {
      this.errorMessage = 'Please fill all required fields correctly.';
      this.employeeForm.markAllAsTouched();
      this.cdr.markForCheck(); // Mark for check if form is invalid
      return;
    }

    this.showDzongkhagDropdown = false;
    this.isSaving = true;
    this.errorMessage = '';
    this.cdr.markForCheck(); // Mark for check when saving starts

    const formValue = this.employeeForm.getRawValue();

    try {
      const branchId = formValue.location ? this.getBranchId(formValue.location) : null;
      if (!branchId && formValue.location) {
        throw new Error('Invalid location selected');
      }
// PROFILE IMAGE HANDLING - Must include in PUT request to preserve it
    // Since backend only supports PUT (which replaces entire record), we must include profile image
    let profileImageToPreserve = null;
    
    if (this.isEditMode) {
      // Get the existing profile image from either field name
      profileImageToPreserve = this.currentEmployee?.profileImg || this.currentEmployee?.profileImage;
    }

      let qualificationsPayload: any[] = [];

      const educationLevel = formValue.educationLevel;
      const isSchoolLevel = educationLevel === 'Secondary' || educationLevel === 'Higher Secondary';

      // Always include main education in the payload if educationLevel is set
      if (educationLevel) {
        qualificationsPayload.push({
          qualificationId: formValue.mainQualificationId || null,
          qualificationType: educationLevel,
          institutionName: isSchoolLevel 
            ? formValue.schoolName || ''
            : formValue.institutionName || '',
          degreeName: isSchoolLevel ? (formValue.courseName || '') : formValue.degreeName || '',
          specialization: isSchoolLevel ? '' : formValue.specialization || '',
          yearOfCompletion: formValue.yearOfCompletion,
          certificateNumber: formValue.certificateNumber || undefined,
          verificationStatus: 'Pending',
        });
      }

      // Add additional educations
      this.educations.controls
        .filter(control => {
          const educationGroup = control as FormGroup;
          const additionalEducationLevel = educationGroup.get('educationLevel')?.value;
          const yearOfCompletion = educationGroup.get('yearOfCompletion')?.value;
          return additionalEducationLevel && yearOfCompletion;
        })
        .map(control => {
          const educationGroup = control as FormGroup;
          const additionalEducationLevel = educationGroup.get('educationLevel')?.value;
          const isAdditionalSchoolLevel = additionalEducationLevel === 'Secondary' || additionalEducationLevel === 'Higher Secondary';
          
          qualificationsPayload.push({
            qualificationId: educationGroup.get('qualificationId')?.value || null,
            qualificationType: additionalEducationLevel,
            institutionName: isAdditionalSchoolLevel 
              ? educationGroup.get('schoolName')?.value || ''
              : educationGroup.get('institutionName')?.value || '',
            degreeName: isAdditionalSchoolLevel ? (educationGroup.get('courseName')?.value || '') : educationGroup.get('degreeName')?.value || '',
            specialization: isAdditionalSchoolLevel ? '' : educationGroup.get('specialization')?.value || '',
            yearOfCompletion: educationGroup.get('yearOfCompletion')?.value,
            certificateNumber: educationGroup.get('certificateNumber')?.value || undefined,
            verificationStatus: 'Pending',
          });
        });
      
      const payload = {
        employee: {
          ...(this.isEditMode && formValue.empId && { empId: formValue.empId }),
          empCode: String(formValue.empCode),
          firstName: formValue.firstName,
          middleName: formValue.middleName || '',
          lastName: formValue.lastName,
          dateOfBirth: this.formatDateForAPI(new Date(formValue.dateOfBirth)), // LocalDate
          gender: formValue.gender,
          maritalStatus: formValue.maritalStatus || null,
          nationality: formValue.nationality,
          cidNumber: formValue.cidNumber,
          hireDate: this.formatDateForAPI(new Date(formValue.hireDate)), // LocalDate
          employmentStatus: formValue.employmentStatus,
          employmentType: formValue.employmentType,
          positionId: formValue.position,
          deptId: formValue.department,
          branchId: branchId,
          orgId: formValue.organization,
          shiftId: formValue.shift,
          gradeId: formValue.grade,
          verificationStatus: 'Pending',
           // Include profile image in PUT request to preserve it (PUT replaces entire record)
           // Try both field names to ensure compatibility
           ...(profileImageToPreserve && { 
             profileImg: profileImageToPreserve,
             profileImage: profileImageToPreserve 
           })
        },
        contacts: [{
          ...(this.isEditMode && formValue.contactId && { contactId: formValue.contactId }),
          contactType: 'Email',
          contactName: `${formValue.firstName} ${formValue.lastName}`.trim(),
          relationship: 'Self',
          phonePrimary: formValue.phonePrimary,
          phoneSecondary: formValue.phoneSecondary || '',
          email: formValue.email,
          emailSecondary: formValue.emailSecondary || '',
          priorityLevel: 1,
          isEmergencyContact: false,
          verificationStatus: 'Pending',
        }],
        addresses: [{
          ...(this.isEditMode && formValue.addressId && { addressId: formValue.addressId }),
          addressType: formValue.addressType || 'Permanent',
          addressLine1: formValue.addressLine1,
          addressLine2: formValue.addressLine2 || '',
          postalCode: formValue.postalCode || '',
          thromde: formValue.thromde || '',
          dzongkhag: formValue.dzongkhag || '',
          country: formValue.country || 'Bhutan',
          isCurrent: true,
          proofDocumentType: formValue.proofDocumentType || '',
          verificationStatus: 'Pending',
          effectiveFrom: this.formatDateForAPI(new Date()), // LocalDate
          ...(formValue.effectiveTo && { effectiveTo: this.formatDateForAPI(new Date(formValue.effectiveTo)) }), // LocalDate
        }],
        qualifications: qualificationsPayload,
        bankDetails: [{
          ...(this.isEditMode && formValue.bankDetailId && { bankDetailId: formValue.bankDetailId }),
          bankName: formValue.bankName,
          accountNumber: formValue.accountNumber,
          accountType: formValue.accountType,
          ifscCode: formValue.ifscCode || '',
          accountHolderName: formValue.accountHolderName || '',
          isPrimaryAccount: true,
        }],
        reasonCode: formValue.reasonCode || '',
        approvalReference: formValue.approvalReference || '',
        processedBy: formValue.processedBy || '',
      };
      

      // Backend only supports PUT, so we need to include profile image in payload to preserve it
      const requestObservable = this.isEditMode
        ? this.http.put(`${this.apiUrl}/${this.employeeId}`, payload, this.httpOptions)
        : this.http.post(this.apiUrl, payload, this.httpOptions);

      requestObservable
        .pipe(
          catchError((error: HttpErrorResponse) => {
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (response: any) => {
            this.isSaving = false;
            this.cdr.markForCheck(); // Mark for check on save success
            
            const generatedCode = response?.employee?.empCode || response?.empCode || 'N/A';
            const savedEmpId = response?.employee?.empId || response?.empId;
              
            if (savedEmpId) {
              if (this.isEditMode) {
                this.isSweetAlertActive = true;
                Swal.fire({
                  title: 'Success!',
                  text: 'Employee details updated successfully!',
                  icon: 'success',
                  confirmButtonText: 'OK',
                  confirmButtonColor: '#0d6efd',
                  customClass: {
                    confirmButton: 'btn btn-primary'
                  },
                  willClose: () => {
                    this.router.navigate(['/emp-det']);
                    this.isSweetAlertActive = false;
                    this.cdr.markForCheck(); // Mark for check after SweetAlert closes
                  }
                });
                this.handleProfileImagePreservation(savedEmpId); // Call here after update
              } else {
                const employeeDetails = {
                firstName: formValue.firstName,
                lastName: formValue.lastName,
                email: formValue.email,
                department: this.getDepartmentName(formValue.department),
                position: this.getPositionName(formValue.position)
              };
              this.openProfileUploadModal(savedEmpId, generatedCode, employeeDetails);
            }
            }
          },
          error: (error: HttpErrorResponse) => {
            return throwError(() => error);
          }
        });
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred';
      this.isSaving = false;
      this.cdr.markForCheck(); // Mark for check on exception
    }
  }

  // Add methods for Previous Employment
  addPreviousEmployment(): void {
    const previousEmploymentGroup = this.fb.group({
      companyName: [''],
      jobTitle: [''],
      startDate: [''],
      endDate: [''],
      reasonForLeaving: ['']
    });
    this.previousEmployments.push(previousEmploymentGroup);
  }

  removePreviousEmployment(index: number): void {
    this.previousEmployments.removeAt(index);
  }

  // [All other methods remain exactly the same as in the original code]
  // Including all the helper methods, form handling, education methods, etc.

  onEducationLevelChange(): void {
    const educationLevel = this.employeeForm.get('educationLevel')?.value;
    this.updateEducationFieldVisibility(educationLevel, this.employeeForm);
  }

  onAdditionalEducationLevelChange(educationFormGroup: FormGroup): void {
    const educationLevel = educationFormGroup.get('educationLevel')?.value;
    this.updateEducationFieldVisibility(educationLevel, educationFormGroup);
  }

  private updateEducationFieldVisibility(educationLevel: string, formGroup: FormGroup): void {
    const schoolNameControl = formGroup.get('schoolName');
    const institutionNameControl = formGroup.get('institutionName');
    const degreeNameControl = formGroup.get('degreeName');
    const specializationControl = formGroup.get('specialization');
    const yearOfCompletionControl = formGroup.get('yearOfCompletion');
    const courseNameControl = formGroup.get('courseName');

    if (!schoolNameControl || !institutionNameControl || !degreeNameControl || !specializationControl || !yearOfCompletionControl) {
      return;
    }

    schoolNameControl.clearValidators();
    institutionNameControl.clearValidators();
    degreeNameControl.clearValidators();
    yearOfCompletionControl.clearValidators();
    courseNameControl?.clearValidators(); // Clear validators for courseName

    schoolNameControl.updateValueAndValidity();
    institutionNameControl.updateValueAndValidity();
    degreeNameControl.updateValueAndValidity();
    yearOfCompletionControl.updateValueAndValidity();
    courseNameControl?.updateValueAndValidity(); // Update validity for courseName

    if (formGroup === this.employeeForm) {
      this.showSchoolFields = (educationLevel === 'Secondary' || educationLevel === 'Higher Secondary');
      this.showUniversityFields = !(educationLevel === 'Secondary' || educationLevel === 'Higher Secondary');
    }

    if (educationLevel === 'Secondary' || educationLevel === 'Higher Secondary') {
      schoolNameControl.setValidators(Validators.required);
      yearOfCompletionControl.setValidators([Validators.required, Validators.min(1900), Validators.max(new Date().getFullYear())]);
      courseNameControl?.setValidators(Validators.required); // Course name is required for school levels

      institutionNameControl.setValue('');
      degreeNameControl.setValue('');
      specializationControl.setValue('');
      // For school level, courseName will be mapped to degreeName in payload
    } else if (educationLevel) {
      institutionNameControl.setValidators(Validators.required);
      degreeNameControl.setValidators(Validators.required);
      yearOfCompletionControl.setValidators([Validators.required, Validators.min(1900), Validators.max(new Date().getFullYear())]);
      courseNameControl?.setValue(''); // Clear courseName if not school level

      schoolNameControl.setValue('');
    }

    schoolNameControl.updateValueAndValidity();
    institutionNameControl.updateValueAndValidity();
    degreeNameControl.updateValueAndValidity();
    yearOfCompletionControl.updateValueAndValidity();
    courseNameControl?.updateValueAndValidity(); // Update validity for courseName
  }
  
  get educations(): FormArray {
    return this.employeeForm.get('educations') as FormArray;
  }

  private loadInitialData(): Promise<void> {
    this.isLoading = true;

    return Promise.all([
      this.loadOrganizations(),
      this.loadBranches(),
      this.loadGrades(),
      this.loadShifts(),
      this.loadPositions()
    ])
      .then(() => {
        if (this.organizations.length > 0) {
          this.selectedOrgId = this.organizations[0].orgId;
          this.employeeForm.patchValue({ organization: this.selectedOrgId });
        }

        if (!this.isEditMode && this.branches.length > 0) {
          return this.loadDepartments(this.branches[0].branchId).then(() => {
            if (this.formDepartments.length > 0) {
              this.employeeForm.patchValue({ department: this.formDepartments[0].dept_id });
              this.onDepartmentChange();
            }
          });
        } else if (!this.isEditMode) {
          return Promise.resolve();
        }
        return Promise.resolve();
      })
      .then(() => {
        if (this.isEditMode && this.employeeId) {
          this.loadEmployeeData(this.employeeId);
          this.employeeForm.get('empCode')?.disable();
        } else {
          this.loadNextEmpCode();
          this.employeeForm.get('empCode')?.enable();
        }
      })
      .catch((error) => {
        this.errorMessage = this.extractErrorMessage(error) || 'Failed to load initial data. Please try again.';
        this.isLoading = false;
      });
  }

  private loadEmployeeData(empId: string): void {
    this.isLoading = true;
    this.http.get<ApiEmployeeResponse>(`${this.apiUrl}/${empId}`, this.httpOptions)
      .pipe(
        catchError((error: HttpErrorResponse) => {
          this.errorMessage = 'Failed to load employee data. Please try again later.';
          this.isLoading = false;
          return throwError(() => error);
        })
      )
      .subscribe({
        next: (response) => {
          this.currentEmployee = response.employee;
          this.populateForm(response);
          this.isLoading = false;
        },
        error: (error) => {
          this.isLoading = false;
        }
      });
  }

  private populateForm(employeeData: ApiEmployeeResponse): void {
    const employee = employeeData.employee;
    const contact = employeeData.contacts[0] || {};
    const address = employeeData.addresses[0] || {};
    const bankDetail = employeeData.bankDetails[0] || {};
    let qualifications: Qualification[] = employeeData.qualifications || [];
    let primaryQualification: Qualification | undefined;
    let otherQualifications: Qualification[] = [];

    // Attempt to find the primary qualification using mainQualificationId from employee data
    if (employeeData.employee.mainQualificationId) {
      primaryQualification = qualifications.find(q => q.qualificationId === employeeData.employee.mainQualificationId);
    }

    // If not found or mainQualificationId is not set, use the qualification with the latest yearOfCompletion
    if (!primaryQualification && qualifications.length > 0) {
      primaryQualification = qualifications.reduce((latest, current) => {
        return (current.yearOfCompletion || 0) > (latest.yearOfCompletion || 0) ? current : latest;
      });
    }

    // All other qualifications are additional
    otherQualifications = qualifications.filter(q => q !== primaryQualification);

    this.employeeForm.patchValue({
      empCode: employee.empCode || '',
      empId: employee.empId || '',
      nationality: employee.nationality || 'Bhutanese',
      cidNumber: employee.cidNumber,
      firstName: employee.firstName,
      middleName: employee.middleName,
      lastName: employee.lastName,
      dateOfBirth: this.formatDateForInput(employee.dateOfBirth),
      gender: employee.gender,
      maritalStatus: employee.maritalStatus,
      organization: employee.orgId,
      hireDate: this.formatDateForInput(employee.hireDate),
      employmentType: employee.employmentType,
      department: employee.deptId,
      position: employee.positionId,
      location: this.branches.find(b => b.branchId === employee.branchId)?.branchName || '',
      grade: employee.gradeId,
      shift: employee.shiftId,
      employmentStatus: employee.employmentStatus,
      email: contact.email,
      emailSecondary: contact.emailSecondary || '',
      phonePrimary: contact.phonePrimary,
      phoneSecondary: contact.phoneSecondary || '',
      contactId: contact.contactId || '',
      bankDetailId: bankDetail.bankDetailId || '',
      bankName: bankDetail.bankName,
      accountNumber: bankDetail.accountNumber,
      accountType: bankDetail.accountType,
      ifscCode: bankDetail.ifscCode || '',
      accountHolderName: bankDetail.accountHolderName || '',
      educationLevel: primaryQualification?.qualificationType || '',
      schoolName: primaryQualification?.schoolName || '',
      institutionName: primaryQualification?.institutionName || '',
      degreeName: (primaryQualification?.qualificationType === 'Secondary' || primaryQualification?.qualificationType === 'Higher Secondary') ? '' : primaryQualification?.degreeName || '',
      courseName: (primaryQualification?.qualificationType === 'Secondary' || primaryQualification?.qualificationType === 'Higher Secondary') ? (primaryQualification?.degreeName || '') : '',
      specialization: primaryQualification?.specialization || '',
      yearOfCompletion: primaryQualification?.yearOfCompletion || null,
      mainQualificationId: primaryQualification?.qualificationId || '',
      certificateNumber: primaryQualification?.certificateNumber || '',
      addressType: address.addressType || 'Permanent',
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2,
      addressId: address.addressId || '',
      postalCode: address.postalCode || '',
      proofDocumentType: address.proofDocumentType || '',
      thromde: address.thromde,
      dzongkhag: address.dzongkhag,
      country: address.country || 'Bhutan',
      // CRITICAL: Ensure profile image is preserved - handle both field names
      profileImage: employee.profileImg || employee.profileImage || '',
    });

    // Set profile image URL for display in edit mode - handle both field names
    const existingProfileImage = employee.profileImg || employee.profileImage;
    if (this.isEditMode && existingProfileImage) {
      this.profileImageUrl = existingProfileImage;
    }
    // console.log('PopulateForm: mainQualificationId after patchValue:', this.employeeForm.get('mainQualificationId')?.value);

    this.educations.clear();
    otherQualifications.forEach(qualification => {
      this.addEducation(qualification);
    });
    
    // After adding all additional educations, update their field visibility
    this.educations.controls.forEach(control => {
      this.onAdditionalEducationLevelChange(control as FormGroup);
    });
    
    this.onNationalityChange();
    this.onBranchChangeInForm();
    if (employee.gradeId) {
      this.onGradeChange({ target: { value: employee.gradeId } } as any);
    }
  }

  private formatDateForInput(dateString: string): string {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toISOString().split('T')[0];
  }

  // TrackBy functions for *ngFor directives
  trackByOrgId(index: number, organization: any): string { return organization.orgId; }
  trackByBranchId(index: number, branch: Branch): string { return branch.branchId; }
  trackByDeptId(index: number, department: Department): string { return department.dept_id; }
  trackByPositionId(index: number, position: Position): string { return position.positionId; }
  trackByGradeId(index: number, grade: Grade): string { return grade.gradeId; }
  trackByShiftId(index: number, shift: Shift): string { return shift.shiftId; }
  trackByQualificationId(index: number, qualification: Qualification): string { return qualification.qualificationId || index.toString(); }
  trackByPreviousEmploymentIndex(index: number, employment: any): number { return index; }
  trackByFile(index: number, file: File): string { return file.name + file.size; }
  trackByDzongkhag(index: number, dzongkhag: string): string { return dzongkhag; }

  private loadOrganizations(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<any[]>(this.orgApiUrl, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (orgs) => {
            this.organizations = orgs;
            resolve();
            this.cdr.markForCheck(); // Mark for check after organizations loaded
          },
          error: (error) => {
            reject(error);
            this.cdr.markForCheck(); // Mark for check on error
          }
        });
    });
  }

  private loadBranches(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<Branch[]>(this.branchApiUrl, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            resolve();
            return of([]);
          })
        )
        .subscribe({
          next: (branches) => {
            this.branches = branches;
            resolve();
            this.cdr.markForCheck(); // Mark for check after branches loaded
          },
          error: (error) => {
            reject(error);
            this.cdr.markForCheck(); // Mark for check on error
          }
        });
    });
  }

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
              resolve();
              this.cdr.markForCheck(); // Mark for check after departments loaded
            } else {
              reject(new Error('Invalid department data'));
              this.cdr.markForCheck(); // Mark for check on error
            }
          },
          error: (error) => {
            reject(error);
            this.cdr.markForCheck(); // Mark for check on error
          }
        });
    });
  }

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
            resolve();
            this.cdr.markForCheck(); // Mark for check after positions loaded
          },
          error: (error) => {
            reject(error);
            this.cdr.markForCheck(); // Mark for check on error
          }
        });
    });
  }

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
            this.cdr.markForCheck(); // Mark for check after grades loaded
          },
          error: (error) => {
            reject(error);
            this.cdr.markForCheck(); // Mark for check on error
          }
        });
    });
  }

  private loadShifts(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<Shift[]>(this.shiftApiUrl, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            this.errorMessage = 'Failed to load shifts. Please try again later.';
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (shifts) => {
            this.shifts = shifts;
            resolve();
            this.cdr.markForCheck(); // Mark for check after shifts loaded
          },
          error: (error) => {
            reject(error);
            this.cdr.markForCheck(); // Mark for check on error
          }
        });
    });
  }

  private loadNextEmpCode(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<string>(`${this.apiUrl}/next-emp-code`, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            this.errorMessage = 'Failed to load next employee code. Please try again later.';
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (nextEmpCode) => {
            this.employeeForm.patchValue({ empCode: nextEmpCode });
            resolve();
            this.cdr.markForCheck(); // Mark for check after emp code loaded
          },
          error: (error) => {
            reject(error);
            this.cdr.markForCheck(); // Mark for check on error
          }
        });
    });
  }

  // Tab navigation methods
  selectTab(tab: string): void {
    this.activeTab = tab;
    this.cdr.markForCheck(); // Mark for check after tab change
  }

  isTabActive(tab: string): boolean {
    return this.activeTab === tab;
  }

  goToNextTab(): void {
    const currentTabIndex = this.tabOrder.indexOf(this.activeTab);
    if (currentTabIndex < this.tabOrder.length - 1) {
      if (this.isCurrentTabValid()) {
        this.selectTab(this.tabOrder[currentTabIndex + 1]);
      } else {
        this.errorMessage = 'Please fill all required fields on the current tab correctly.';
        this.markCurrentTabControlsAsTouched();
        this.cdr.markForCheck(); // Mark for check if tab is invalid
      }
    }
  }

  goToPreviousTab(): void {
    const currentTabIndex = this.tabOrder.indexOf(this.activeTab);
    if (currentTabIndex > 0) {
      this.selectTab(this.tabOrder[currentTabIndex - 1]);
    }
  }

  isCurrentTabValid(): boolean {
    const controlsForCurrentTab = this.tabControlMap[this.activeTab];
    if (!controlsForCurrentTab) {
      return true;
    }
    const isValid = controlsForCurrentTab.every(controlName => {
      const control = this.employeeForm.get(controlName);
      const controlIsValid = control ? control.valid : true;
      return controlIsValid;
    });
    return isValid;
  }

  markCurrentTabControlsAsTouched(): void {
    const controlsForCurrentTab = this.tabControlMap[this.activeTab];
    controlsForCurrentTab.forEach(controlName => {
      const control = this.employeeForm.get(controlName);
      if (control) {
        control.markAsTouched();
        control.updateValueAndValidity();
      }
    });
    this.cdr.markForCheck(); // Mark for check after marking controls as touched
  }

  // Form handling methods
  onOrganizationChange(): void {
    const orgId = this.employeeForm.get('organization')?.value;
    if (orgId) {
      this.selectedOrgId = orgId;
      this.loadBranches();
      this.cdr.markForCheck(); // Mark for check after org change
    }
  }

  onBranchChangeInForm(): void {
    const selectedBranchName = this.employeeForm.get('location')?.value;
    const selectedBranch = this.branches.find(b => b.branchName === selectedBranchName);

    if (selectedBranch) {
      this.loadDepartments(selectedBranch.branchId).then(() => {
        const currentDepartmentValue = this.employeeForm.get('department')?.value;
        const departmentExistsInNewList = this.formDepartments.some(d => d.dept_id === currentDepartmentValue);

        if (currentDepartmentValue && departmentExistsInNewList) {
          // If current department is still valid, keep it
          this.employeeForm.get('department')?.setValue(currentDepartmentValue);
        } else if (this.formDepartments.length > 0) {
          // Otherwise, set to the first department in the new list
          this.employeeForm.get('department')?.setValue(this.formDepartments[0].dept_id);
        } else {
          // If no departments, clear the field
          this.employeeForm.get('department')?.setValue('');
        }
        this.onDepartmentChange();
        this.cdr.markForCheck(); // Mark for check after branch change
      });
    }
  }

  onNationalityChange(): void {
    const nationalityControl = this.employeeForm.get('nationality');
    const cidNumberControl = this.employeeForm.get('cidNumber');
    if (!nationalityControl || !cidNumberControl) return;

    const selectedNationality = nationalityControl.value;

    cidNumberControl.clearValidators();
    cidNumberControl.setValidators(Validators.required);

    if (selectedNationality === 'Bhutanese') {
      cidNumberControl.addValidators(Validators.pattern(/^[0-9]+$/));
    }
    cidNumberControl.updateValueAndValidity();

    const addressLine1 = this.employeeForm.get('addressLine1');
    const addressLine2 = this.employeeForm.get('addressLine2');
    const thromde = this.employeeForm.get('thromde');
    const dzongkhag = this.employeeForm.get('dzongkhag');

    addressLine1?.clearValidators();
    addressLine2?.clearValidators();
    thromde?.clearValidators();
    dzongkhag?.clearValidators();

    addressLine1?.setValidators(Validators.required);

    if (selectedNationality === 'Bhutanese') {
      dzongkhag?.setValidators(Validators.required);
      addressLine1?.setValidators(Validators.required);
      thromde?.setValidators(Validators.required);
      
      if (addressLine2?.value) {
        this.employeeForm.patchValue({ addressLine2: '' });
      }
    } else {
      addressLine1?.setValidators(Validators.required);
      addressLine2?.setValidators(Validators.required);

      if (thromde?.value || dzongkhag?.value) {
        this.employeeForm.patchValue({
          thromde: '',
          dzongkhag: ''
        });
      }
    }

    addressLine1?.updateValueAndValidity();
    addressLine2?.updateValueAndValidity();
    thromde?.updateValueAndValidity();
    dzongkhag?.updateValueAndValidity();
    this.cdr.markForCheck(); // Mark for check after nationality change
  }

  onDepartmentChange(): void {
    const positionControl = this.employeeForm.get('position');
    positionControl?.enable();

    if (this.positions.length > 0 && !positionControl?.value) {
      positionControl?.setValue(this.positions[0].positionId);
    }
    this.cdr.markForCheck(); // Mark for check after department change
  }
  // Method to handle profile image preservation after employee update
  private handleProfileImagePreservation(empId: string): void {
    if (!this.isEditMode || !this.currentEmployee) {
      return;
    }

    const existingProfileImage = this.currentEmployee.profileImg || this.currentEmployee.profileImage;
    
    if (existingProfileImage) {
      // Check if the profile image still exists by making a HEAD request
      this.http.head(`${this.apiUrl}/${empId}/viewProfileImage`, this.httpOptions)
        .subscribe({
          next: () => {
            this.cdr.markForCheck(); // Mark for check after HEAD request
          },
          error: (error) => {
            // If the image was deleted, we need to re-upload it
            this.restoreProfileImage(empId, existingProfileImage);
            this.cdr.markForCheck(); // Mark for check on error
          }
        });
    }
  }

  // Method to restore profile image if it was deleted
  private restoreProfileImage(empId: string, imageUrl: string): void {
    
    // Fetch the image from the URL and re-upload it
    fetch(imageUrl)
      .then(response => response.blob())
      .then(blob => {
        const formData = new FormData();
        formData.append('file', blob, 'profile-image.jpg');
        
        this.http.post(`${this.apiUrl}/${empId}/profile-picture`, formData)
          .subscribe({
            next: (response) => {
              this.cdr.markForCheck(); // Mark for check on restore success
            },
            error: (error) => {
              this.cdr.markForCheck(); // Mark for check on restore error
            }
          });
      })
      .catch(error => {
        this.cdr.markForCheck(); // Mark for check on fetch error
      });
  }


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
    this.cdr.markForCheck(); // Mark for check after grade change
  }

  private fetchSalaryStructure(gradeId: string): void {
    this.http.get<SalaryStructure>(`${this.gradeApiUrl}/${gradeId}/with-salary-structure`, this.httpOptions)
      .pipe(
        catchError((error: HttpErrorResponse) => {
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
          this.cdr.markForCheck(); // Mark for check after salary structure loaded
        },
        error: (error) => {
          this.cdr.markForCheck(); // Mark for check on error
        }
      });
  }

  // Education methods
  addEducation(education?: Qualification): void {
    const newEducationGroup = this.createEducationFormGroup(education);
    this.educations.push(newEducationGroup);
    this.updateEducationFieldVisibility(newEducationGroup.get('educationLevel')?.value, newEducationGroup);
    this.cdr.markForCheck(); // Mark for check after adding education
  }

  private createEducationFormGroup(education?: any): FormGroup {
    const isSchoolLevel = education?.qualificationType === 'Secondary' || education?.qualificationType === 'Higher Secondary';
    return this.fb.group({
      qualificationId: [education?.qualificationId || ''],
      educationLevel: [education?.qualificationType || '', Validators.required],
      schoolName: [isSchoolLevel ? (education?.institutionName || '') : ''],
      courseName: [isSchoolLevel ? (education?.degreeName || '') : ''], // Map degreeName to courseName for school levels
      institutionName: [!isSchoolLevel ? (education?.institutionName || '') : ''],
      degreeName: [!isSchoolLevel ? (education?.degreeName || '') : ''], // Only use degreeName for non-school levels
      specialization: [education?.specialization || ''],
      yearOfCompletion: [education?.yearOfCompletion || null, [Validators.required, Validators.min(1900), Validators.max(new Date().getFullYear())]],
      certificateNumber: [education?.certificateNumber || ''],
      verificationStatus: [education?.verificationStatus || 'Pending'],
    });
  }

  removeEducation(index: number): void {
    this.educations.removeAt(index);
    this.cdr.markForCheck(); // Mark for check after removing education
  }

  // Document methods
  triggerFileInput(): void {
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
  }

  onFileSelected(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target.files) {
      const files = Array.from(target.files);
      this.selectedFiles = [...this.selectedFiles, ...files];
      this.cdr.markForCheck(); // Mark for check after file selection
    }
  }

  removeFile(index: number): void {
    this.selectedFiles.splice(index, 1);
    this.cdr.markForCheck(); // Mark for check after removing file
  }

  // User creation modal methods
  private openUserCreationModal(empId: string, empCode: string, details: any): void {
    this.newEmployeeId = empId;
    this.newEmployeeCode = empCode;
    this.newEmployeeDetails = details;
    
    setTimeout(() => {
      this.showUserCreationModal = true;
      this.cdr.markForCheck(); // Mark for check after showing modal
    }, 100);
  }

  closeUserCreationModal(): void {
    this.showUserCreationModal = false;
    this.isCreatingUser = false;
    this.newEmployeeId = null;
    this.newEmployeeCode = '';
    this.newEmployeeDetails = null;
    this.cdr.markForCheck(); // Mark for check after closing modal
  }

  confirmUserCreation(): void {
    if (!this.newEmployeeId) {
      alert('No employee ID found for user creation.');
      return;
    }
    
    this.isCreatingUser = true;
    this.cdr.markForCheck(); // Mark for check when creating user
    
    this.createUserAccount(this.newEmployeeId).subscribe({
      next: (response: any) => {
        this.isCreatingUser = false;
        this.closeUserCreationModal();
        this.cdr.markForCheck(); // Mark for check on user creation success
        
        if (response.success) {
          alert(`User account created successfully! ${response.message || ''}`);
        } else {
          alert(`User account creation completed with status: ${response.message || 'Unknown status'}`);
        }
        
        this.goBack();
      },
      error: (error) => {
        alert(`${error.message} You can create the user account manually later.`);
      }
    });
  }

  declineUserCreation(): void {
    this.closeUserCreationModal();
    alert('Employee saved successfully. You can create a user account later from the user management section.');
    this.goBack();
    this.cdr.markForCheck(); // Mark for check after declining user creation
  }

  private createUserAccount(empId: string): Observable<any> {
    if (!empId) {
      return throwError(() => new Error('Missing employee ID for user account creation'));
    }

    return this.http.post(
      `${environment.apiUrl}/api/auth/user-accounts/create/${empId}`, 
      null,
      { 
        headers: this.httpOptions.headers,
        observe: 'response',
        responseType: 'text'
      }
    ).pipe(
      map(response => {
        if (response.status >= 200 && response.status < 300) {
          return {
            success: true,
            status: response.status,
            message: response.body || 'User account created successfully',
            data: response.body
          };
        }
        
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }),
      
      catchError(error => {
        return throwError(() => error);
      })
    );
  }

  // Utility methods
  goBack(): void {
    this.router.navigate(['/emp-det'], { relativeTo: this.route });
  }

  resetForm(): void {
    if (confirm('Are you sure you want to reset the form? All entered data will be lost.')) {
      this.employeeForm.reset({
        nationality: 'Bhutanese',
        addressType: 'Permanent',
        country: 'Bhutan',
        organization: this.selectedOrgId,
        educationLevel: '',
        yearOfCompletion: null
      });
      this.selectedFiles = [];
      this.errorMessage = '';
      this.activeTab = 'basic';
      this.onNationalityChange();
      this.onEducationLevelChange(); // This will now only affect additional educations
      this.cdr.markForCheck(); // Mark for check after form reset
    }
  }

  private getBranchId(locationName: string): string {
    if (!locationName) {
      return '';
    }

    const branch = this.branches.find(b =>
      b.branchName.trim().toLowerCase() === locationName.trim().toLowerCase()
    );

    if (!branch) {
      throw new Error(`Branch not found for location: ${locationName}`);
    }

    return branch.branchId;
  }

  private getDepartmentName(deptId: string): string {
    const dept = this.formDepartments.find(d => d.dept_id === deptId);
    return dept?.dept_name || 'Not specified';
  }

  private getPositionName(positionId: string): string {
    const position = this.positions.find(p => p.positionId === positionId);
    return position?.positionName || 'Not specified';
  }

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
      }

      return `Server error: ${error.status} ${error.statusText}`;
    }

    return error.message || 'An unknown error occurred';
  }

  filterDzongkhags(value: string): void {
    if (value) {
      this.filteredDzongkhags = this.dzongkhags.filter(dzongkhag =>
        dzongkhag.toLowerCase().includes(value.toLowerCase())
      );
      this.showDzongkhagDropdown = this.filteredDzongkhags.length > 0;
    } else {
      this.filteredDzongkhags = [...this.dzongkhags];
      this.showDzongkhagDropdown = true;
    }
    this.cdr.markForCheck(); // Mark for check after filtering dzongkhags
  }

  selectDzongkhag(dzongkhag: string): void {
    this.employeeForm.get('dzongkhag')?.setValue(dzongkhag);
    this.showDzongkhagDropdown = false;
    this.cdr.markForCheck(); // Mark for check after selecting dzongkhag
  }

  onDzongkhagInputFocus(): void {
    if (!this.isSweetAlertActive) {
    this.filterDzongkhags(this.employeeForm.get('dzongkhag')?.value || '');
    this.showDzongkhagDropdown = true;
    this.cdr.markForCheck(); // Mark for check on focus
    }
  }

  onDzongkhagInputBlur(): void {
    setTimeout(() => {
      this.showDzongkhagDropdown = false;
      this.cdr.markForCheck(); // Mark for check after blur
    }, 150);
  }
}