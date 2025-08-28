import { Component, EventEmitter, Output, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { finalize } from 'rxjs/operators';
import { LeaveService } from '../../../services/leave.service';
import { EmployeeTransferService } from '../../../services/employee-transfer.service';
import Swal from 'sweetalert2';
import { AuthService } from '../../../core/services/auth.service';
import { formatDate } from '@angular/common';
import { MatDatepicker, MatDatepickerInputEvent } from '@angular/material/datepicker';
import { MatDateFormats, NativeDateAdapter, DateAdapter, MAT_DATE_FORMATS } from '@angular/material/core';

// Custom date adapter to handle date formatting
import { Injectable } from '@angular/core';

@Injectable()
class AppDateAdapter extends NativeDateAdapter {
  override format(date: Date, displayFormat: Object): string {
    if (displayFormat === 'input') {
      const day = date.getDate();
      const month = date.getMonth() + 1;
      const year = date.getFullYear();
      return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
    }
    return date.toDateString();
  }
}

const APP_DATE_FORMATS: MatDateFormats = {
  parse: {
    dateInput: { month: 'short', year: 'numeric', day: 'numeric' },
  },
  display: {
    dateInput: 'input',
    monthYearLabel: { year: 'numeric', month: 'numeric' },
    dateA11yLabel: { year: 'numeric', month: 'long', day: 'numeric' },
    monthYearA11yLabel: { year: 'numeric', month: 'long' },
  }
};

// Add this enum (or use your existing role definitions)
enum UserRole {
  EMPLOYEE = 'employee',
  HR_MANAGER = 'hr_manager',
  ADMIN = 'admin'
}

// Material Modules
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatNativeDateModule } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  providers: [
    { provide: DateAdapter, useClass: AppDateAdapter },
    { provide: MAT_DATE_FORMATS, useValue: APP_DATE_FORMATS }
  ],
  selector: 'app-leave-application',
  standalone: true,
  imports: [
    CommonModule, 
    ReactiveFormsModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatNativeDateModule,
    MatButtonModule,
    MatIconModule
  ],
  templateUrl: './leave-form.component.html',
  styleUrls: ['./leave-form.component.scss']
})
export class LeaveFormComponent implements OnInit {
  @Output() close = new EventEmitter<void>();
  @Output() submitted = new EventEmitter<boolean>();
  
  leaveForm: FormGroup;
  isLoading = false;
  errorMessage: string | null = null;
  today = new Date().toISOString().split('T')[0];
  
  leaveTypes: { id: string; name: string }[] = [];
  isEmployee = false;
  holidays: {date: string, name: string, dateObj: Date}[] = [];
  branchId: string | null = null;
  holidayDates: string[] = []; // For quick lookup
  isHrManager = false;
  isAdmin = false;
  
  // Date picker references
  @ViewChild('fromDatePicker') fromDatePicker: MatDatepicker<Date>;
  @ViewChild('toDatePicker') toDatePicker: MatDatepicker<Date>;

  constructor(
    private fb: FormBuilder, 
    private leaveService: LeaveService,
    private router: Router,
    private authService: AuthService,
    private employeeTransferService: EmployeeTransferService
  ) {
    // Initialize form with all controls enabled by default
    this.leaveForm = this.fb.group({
      cid: ['', [Validators.required]],
      leaveTypeId: ['', [Validators.required]],
      leaveName: ['', [Validators.required]],
      fromDate: ['', [Validators.required, this.dateValidator()]],
      toDate: ['', [Validators.required, this.dateValidator()]],
      reason: ['', [Validators.required, Validators.minLength(10)]],
      medicalCertificateAttached: [false],
      handoverDetails: ['', [Validators.required]]
    });
  }

  ngOnInit(): void {
    this.initializeForm();
    this.loadLeaveTypes();
    this.checkUserRole();
    this.loadEmployeeAndHolidays();
    this.fetchEmployeeCid();
    
    // Set up form controls based on user role after component initialization
    if (this.isEmployee) {
      this.leaveForm.get('cid')?.disable();
    }

    // Disable toDate initially and enable/disable based on fromDate changes
    this.leaveForm.get('toDate')?.disable();
    this.leaveForm.get('fromDate')?.valueChanges.subscribe(value => {
      const toDateControl = this.leaveForm.get('toDate');
      if (value) {
        toDateControl?.enable();
      } else {
        toDateControl?.disable();
        toDateControl?.reset();
      }
    });
  }

  private initializeForm(): void {
    // Form is already initialized in the constructor
  }

  private loadLeaveTypes(): void {
    this.isLoading = true;
    this.leaveService.getAllLeaveTypes()
      .pipe(
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (response) => {
          if (response && Array.isArray(response) && response.length > 0) {
            this.leaveTypes = response;
            const defaultLeave = this.leaveTypes[0];
            this.leaveForm.patchValue({
              leaveTypeId: defaultLeave.id,
              leaveName: defaultLeave.name
            });
          } else {
            this.leaveTypes = [];
            this.errorMessage = 'No leave types available. Please contact support.';
          }
        },
        error: (error) => {
          this.errorMessage = 'Failed to load leave types. Please try again later.';
          this.leaveTypes = [];
        }
      });
  }

  private loadEmployeeAndHolidays(): void {
    const currentUser = this.authService.currentUserValue;
    if (currentUser && currentUser.empId) {
      this.leaveService.getEmployeeById(currentUser.empId).subscribe({
        next: (response) => {
          if (response.employee && response.employee.branchId) {
            this.branchId = response.employee.branchId;
            this.loadHolidays(this.branchId);
          }
        },
        error: (error) => {
          console.error('Error loading employee data:', error);
        }
      });
    }
  }

  private loadHolidays(branchId: string): void {
    this.leaveService.getHolidaysByBranch(branchId).subscribe({
      next: (holidays) => {
        this.holidays = holidays.map((holiday: any) => {
          const date = new Date(holiday.holidayDate);
          return {
            date: formatDate(date, 'yyyy-MM-dd', 'en-US'),
            name: holiday.holidayName || 'Holiday',
            dateObj: date
          };
        });
        this.holidayDates = this.holidays.map(h => h.date);
        // Re-validate form to apply holiday validation
        this.leaveForm.get('fromDate')?.updateValueAndValidity();
        this.leaveForm.get('toDate')?.updateValueAndValidity();
      },
      error: (error) => {
        console.error('Error loading holidays:', error);
      }
    });
  }

  // Apply custom class to holiday dates in the date picker
  dateClass: (date: Date) => string = (date: Date): string => {
    const dateStr = formatDate(date, 'yyyy-MM-dd', 'en-US');
    if (this.isHoliday(dateStr)) {
      return 'holiday';
    }
    return '';
  };

  // Custom date filter for MatDatepicker
  dateFilter = (date: Date | null): boolean => {
    if (!date) return false;
    
    // Skip Sundays only (0 = Sunday, 6 = Saturday)
    const day = date.getDay();
    if (day === 0) {
      return false;
    }
    
    // Skip holidays
    const dateStr = formatDate(date, 'yyyy-MM-dd', 'en-US');
    return !this.holidayDates.includes(dateStr);
  };
  
  // Get holiday tooltip for a specific date
  getHolidayTooltip(date: Date): string | null {
    if (!date) return null;
    const dateStr = formatDate(date, 'yyyy-MM-dd', 'en-US');
    const holiday = this.holidays.find(h => h.date === dateStr);
    return holiday ? holiday.name : null;
  }

  isHoliday(date: string): boolean {
    return this.holidayDates.includes(date);
  }

  getHolidayName(date: string): string {
    const holiday = this.holidays.find(h => h.date === date);
    return holiday ? holiday.name : '';
  }

  getDateHolidayTooltip(dateString: string): string {
    if (!dateString) return 'Select a date';
    
    const date = new Date(dateString);
    const day = date.getDay();
    const formattedDate = formatDate(date, 'yyyy-MM-dd', 'en-US');
    
    if (day === 0 || day === 6) {
      return 'Weekend - ' + (day === 0 ? 'Sunday' : 'Saturday');
    }
    
    if (this.isHoliday(formattedDate)) {
      return `Holiday: ${this.getHolidayName(formattedDate)}`;
    }
    
    return 'Working day';
  }

  private dateValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      if (!control.value) {
        return null; // Let required validator handle empty values
      }

      const date = new Date(control.value);
      const day = date.getDay();
      const formattedDate = formatDate(date, 'yyyy-MM-dd', 'en-US');

      // Check if date is a Sunday (0 = Sunday, 6 = Saturday)
      if (day === 0) {
        return { weekend: true };
      }

      // Check if date is a holiday
      if (this.isHoliday(formattedDate)) {
        return { 
          holiday: true,
          holidayName: this.getHolidayName(formattedDate)
        };
      }

      return null; // Date is valid
    };
  }

  getDateErrorMessage(controlName: string): string {
    const control = this.leaveForm.get(controlName);
    if (control?.hasError('required')) {
      return 'This field is required';
    }
    if (control?.hasError('weekend')) {
      return 'Weekends are not allowed';
    }
    if (control?.hasError('holiday')) {
      const holidayName = control.getError('holidayName');
      return `Selected date is a holiday: ${holidayName || 'Holiday'}`;
    }
    if (control?.hasError('matDatepickerMin')) {
      return 'Date cannot be in the past';
    }
    return '';
  }

  onFromDateChange(): void {
    const fromDate = this.leaveForm.get('fromDate')?.value;
    const toDate = this.leaveForm.get('toDate')?.value;
    
    if (fromDate && toDate && new Date(toDate) < new Date(fromDate)) {
      this.leaveForm.patchValue({ toDate: fromDate });
    }
    
    // Re-validate toDate when fromDate changes
    this.leaveForm.get('toDate')?.updateValueAndValidity();
  }

  private checkUserRole(): void {
    const currentUser = this.authService.currentUserValue;
    if (currentUser) {
      const userRole = currentUser.roleName?.toLowerCase();
      this.isEmployee = userRole === UserRole.EMPLOYEE;
      this.isHrManager = userRole === UserRole.HR_MANAGER;
      this.isAdmin = userRole === UserRole.ADMIN;
    }
  }

  private fetchEmployeeCid(): void {
    const currentUser = this.authService.currentUserValue;
    if (!currentUser) {
      this.errorMessage = 'User not authenticated. Please log in again.';
      return;
    }

    if (this.isEmployee) {
      // For employees, disable and fetch CID
      this.leaveForm.get('cid')?.disable();
      if (currentUser.empId) {
        this.employeeTransferService.getEmployeeProfile(currentUser.empId).subscribe({
          next: (profile) => {
            if (profile.cidNumber) {
              this.leaveForm.patchValue({ cid: profile.cidNumber });
            } else {
              this.errorMessage = 'Could not retrieve your CID. Please contact HR.';
            }
          },
          error: (error) => {
            console.error('Error fetching employee profile:', error);
            this.errorMessage = 'Failed to load your profile. Please try again later.';
          }
        });
      }
    } else {
      // For HR/Admin, keep field enabled
      this.leaveForm.get('cid')?.enable();
    }
  }

  // Calculate working days and adjust end date to exclude non-working days
  private calculateWorkingDaysAndAdjustEndDate(startDate: Date, endDate: Date): { workingDays: number, adjustedEndDate: Date } {
    let workingDays = 0;
    const current = new Date(startDate);
    const end = new Date(endDate);
    let adjustedEndDate = new Date(startDate);
    
    // Reset time part to avoid timezone issues
    current.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    adjustedEndDate.setHours(0, 0, 0, 0);
    
    // Create a date string in YYYY-MM-DD format for comparison
    const toISODateString = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    
    // Convert holiday dates to the same format for comparison
    const formattedHolidays = this.holidays.map(h => h.date);
    
    // Loop through each day in the range
    const currentDate = new Date(current);
    const endDateObj = new Date(end);
    
    while (currentDate <= endDateObj) {
      const dayOfWeek = currentDate.getDay();
      const dateStr = toISODateString(currentDate);
      
      // Check if it's a working day (not Sunday and not a holiday)
      if (dayOfWeek !== 0 && !formattedHolidays.includes(dateStr)) {
        workingDays++;
        adjustedEndDate = new Date(currentDate); // Update the adjusted end date to the last working day
      }
      
      // Move to next day
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    return { workingDays, adjustedEndDate };
  }
  
  // Helper method to check if a date is a working day
  private isWorkingDay(date: Date): boolean {
    const dayOfWeek = date.getDay();
    if (dayOfWeek === 0) return false; // Sunday
    
    const dateStr = formatDate(date, 'yyyy-MM-dd', 'en-US');
    return !this.holidayDates.includes(dateStr);
  }

  async onSubmit() {
    if (this.leaveForm.invalid) {
      this.leaveForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.errorMessage = null;

    const fromDate = new Date(this.leaveForm.get('fromDate')?.value);
    const toDate = new Date(this.leaveForm.get('toDate')?.value);
    
    // Calculate working days and get adjusted end date
    const { workingDays, adjustedEndDate } = this.calculateWorkingDaysAndAdjustEndDate(fromDate, toDate);
    
    if (workingDays <= 0) {
      this.isLoading = false;
      this.errorMessage = 'The selected date range contains only weekends and/or holidays. Please select valid working days.';
      return;
    }
    
    // Format dates as YYYY-MM-DD strings
    const formatDateToYMD = (date: Date): string => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    
    const fromDateStr = formatDateToYMD(fromDate);
    const adjustedToDateStr = formatDateToYMD(adjustedEndDate);
    const originalToDateStr = formatDateToYMD(toDate);

    const formValue = {
      ...this.leaveForm.getRawValue(), // This includes disabled fields
      fromDate: fromDateStr,
      toDate: adjustedToDateStr, // Use the adjusted end date
      totalDays: workingDays // Add the calculated working days
    };
    
    // Show a message if the end date was adjusted
    if (adjustedEndDate.getTime() < toDate.getTime()) {
      const originalDays = Math.ceil((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      Swal.fire({
        title: 'Date Range Adjusted',
        html: `Your leave request has been adjusted to exclude weekends and holidays.<br><br>
               Original: ${fromDateStr} to ${originalToDateStr} (${originalDays} days)<br>
               Adjusted: ${fromDateStr} to ${adjustedToDateStr} (${workingDays} working days)`,
        icon: 'info',
        confirmButtonText: 'OK'
      });
    }

    const formData = {
      cid: formValue.cid,
      leaveTypeId: formValue.leaveTypeId,
      leaveName: formValue.leaveName,
      fromDate: formValue.fromDate,
      toDate: formValue.toDate,
      totalDays: formValue.totalDays, // Include working days in the form data
      reason: formValue.reason,
      medicalCertificateAttached: formValue.medicalCertificateAttached,
      handoverDetails: formValue.handoverDetails
    };

    try {
      const result = await this.leaveService.requestLeave(formData)
        .pipe(finalize(() => this.isLoading = false))
        .toPromise();

      await Swal.fire({
        title: 'Success!',
        text: 'Your leave request has been submitted successfully.',
        icon: 'success',
        confirmButtonText: 'OK',
        confirmButtonColor: '#3085d6',
        customClass: {
          confirmButton: 'swal-confirm-btn'
        }
      });
      
      this.submitted.emit(true);
      // Redirect to ELMR (Leave List) after successful submission
      this.router.navigate(['/leave-list']).then(() => {
        window.scrollTo(0, 0);
      });
    } catch (error: any) {
      let errorMessage = 'Failed to submit leave request. Please try again.';
      
      if (error.status === 0) {
        errorMessage = 'Unable to connect to the server. Please check your internet connection and try again.';
      } else if (error.status === 400) {
        errorMessage = error.error?.message || 'Invalid request. Please check your input and try again.';
      } else if (error.status === 401 || error.status === 403) {
        errorMessage = 'Authentication failed. Please log in again.';
      } else if (error.status === 404) {
        errorMessage = 'The requested resource was not found. Please contact support.';
      } else if (error.status >= 500) {
        errorMessage = 'A server error occurred. Please try again later or contact support.';
      } else {
        errorMessage = error.error?.message || errorMessage;
      }
      
      this.errorMessage = errorMessage;
      
      await Swal.fire({
        title: 'Error!',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK',
        confirmButtonColor: '#d33',
        customClass: {
          confirmButton: 'swal-confirm-btn'
        }
      });
    }
  }

  closeForm() {
    this.close.emit();
  }

  calculateLeaveDays(): number {
    const fromDate = this.leaveForm.get('fromDate')?.value;
    const toDate = this.leaveForm.get('toDate')?.value;
    
    if (!fromDate || !toDate) {
      return 0;
    }

    const start = new Date(fromDate);
    const end = new Date(toDate);
    
    // Reset hours to avoid timezone issues
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    
    // If end date is before start date, return 0
    if (end < start) {
      return 0;
    }
    
    const result = this.calculateWorkingDaysAndAdjustEndDate(start, end);
    return result.workingDays;
  }

  onLeaveTypeChange(event: Event): void {
    const selectElement = event.target as HTMLSelectElement;
    const selectedId = selectElement.value;
    const selectedType = this.leaveTypes.find(type => type.id === selectedId);
    if (selectedType) {
      this.leaveForm.patchValue({
        leaveName: selectedType.name
      });
    }
  }

  private fetchLeaveTypes(): void {
    this.isLoading = true;
    this.leaveService.getAllLeaveTypes()
      .pipe(
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (response) => {
          if (response && Array.isArray(response) && response.length > 0) {
            this.leaveTypes = response;
            const defaultLeave = this.leaveTypes[0];
            this.leaveForm.patchValue({
              leaveTypeId: defaultLeave.id,
              leaveName: defaultLeave.name
            });
          } else {
            this.leaveTypes = [];
            this.errorMessage = 'No leave types available. Please contact support.';
          }
        },
        error: (error) => {
          this.errorMessage = 'Failed to load leave types. Please try again later.';
          this.leaveTypes = [];
        }
      });
  }

  navigateBack() {
    document.body.style.overflow = 'auto';
    
    if (this.close.observers.length > 0) {
      this.close.emit();
    } else {
      this.router.navigate(['/leave-list']).then(() => {
        window.scrollTo(0, 0);
      }).catch(error => {
      });
    }
  }

  private formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toISOString().split('T')[0];
  }
}