import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { interval, Subscription } from 'rxjs';

interface Employee {
  code: string;
  name: string;
  department: string;
}

interface AttendanceRecord {
  id: string;
  empCode: string;
  employee: string;
  department: string;
  date: string;
  clockIn: string;
  clockOut: string;
  lateCheckIn: string;
  totalWorkHours: string;
  overTime: string;
  remarks?: string;
}

@Component({
  selector: 'app-manual-attendance',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './manual-attendance.component.html',
  styleUrl: './manual-attendance.component.scss'
})
export class ManualAttendanceComponent implements OnInit, OnDestroy {
  attendanceForm: FormGroup;
  employees: Employee[] = [];
  todayRecords: AttendanceRecord[] = [];
  maxDate: string;
  successMessage: string = '';
  errorMessage: string = '';
  isSubmitting: boolean = false;
  showInstructions: boolean = false;
  currentDate: Date = new Date();
  currentTime: string = '';
  private timeSubscription?: Subscription;
  private readonly STORAGE_KEY = 'attendance_records';
  private readonly STANDARD_WORK_START = '09:00';
  private readonly STANDARD_WORK_HOURS = 8;

  constructor(private fb: FormBuilder) {
    this.maxDate = this.getTodayDate();
    this.attendanceForm = this.createForm();
    this.initializeEmployees();
  }

  ngOnInit(): void {
    this.loadRecordsFromStorage();
    this.startTimeClock();
    this.setupEmployeeChangeListener();
    this.updateCurrentTime();
  }

  ngOnDestroy(): void {
    if (this.timeSubscription) {
      this.timeSubscription.unsubscribe();
    }
  }

  private createForm(): FormGroup {
    return this.fb.group({
      empCode: ['', Validators.required],
      department: [{ value: '', disabled: true }],
      date: [this.getTodayDate(), [Validators.required, this.todayDateValidator.bind(this)]],
      clockType: ['', Validators.required],
      time: [{ value: this.getCurrentTime(), disabled: true }],
      remarks: ['']
    });
  }

  private initializeEmployees(): void {
    this.employees = [
      // Bhutanese names
      { code: '1001', name: 'Karma Dorji', department: 'IT Support' },
      { code: '1002', name: 'Tshering Wangmo', department: 'Human Resources' },
      { code: '1003', name: 'Ugyen Tenzin', department: 'Finance' },
      { code: '1004', name: 'Dechen Pema', department: 'Administration' },
      { code: '1005', name: 'Sonam Tshering', department: 'Operations' },
      { code: '1006', name: 'Pema Lhamo', department: 'Marketing' },
      { code: '1007', name: 'Kinley Dorji', department: 'Sales' },
      { code: '1008', name: 'Namgay Wangchuk', department: 'IT Support' },
      { code: '1009', name: 'Yangchen Dolma', department: 'Customer Service' },
      { code: '1010', name: 'Jigme Namgyel', department: 'Engineering' },

      // Nepali names
      { code: '1011', name: 'Ram Prasad Sharma', department: 'Accounting' },
      { code: '1012', name: 'Sita Kumari Thapa', department: 'HR Management' },
      { code: '1013', name: 'Krishna Bahadur Gurung', department: 'Security' },
      { code: '1014', name: 'Laxmi Devi Adhikari', department: 'Reception' },
      { code: '1015', name: 'Bishnu Prasad Bhattarai', department: 'Procurement' },
      { code: '1016', name: 'Ganga Maya Rai', department: 'Quality Control' },
      { code: '1017', name: 'Hari Bahadur Tamang', department: 'Logistics' },
      { code: '1018', name: 'Sarita Kumari Magar', department: 'Training' },
      { code: '1019', name: 'Prakash Kumar Shrestha', department: 'Maintenance' },
      { code: '1020', name: 'Radha Devi Pandey', department: 'Documentation' },

      // Mixed departments
      { code: '1056', name: 'Dal Bdr Blon', department: 'Drivers' },
      { code: '1061', name: 'Jigme Gyeltshen', department: 'E-CENTRIC' },
      { code: '1065', name: 'Sharoj Adhikari', department: 'E-CENTRIC' },
      { code: '1069', name: 'Purna Bahadur Subba', department: 'DIMSD' },
      { code: '1070', name: 'Dil Maya Kamar', department: 'SMD' },
      { code: '1071', name: 'Kisan Rai', department: 'All Departments' },
      { code: '1072', name: 'Dorji Wangchuk', department: 'DIMSD' },
      { code: '1100', name: 'Jiwan Thapa', department: 'DIMSD' }
    ];
  }

  private setupEmployeeChangeListener(): void {
    this.attendanceForm.get('empCode')?.valueChanges.subscribe(empCode => {
      if (empCode) {
        const employee = this.employees.find(e => e.code === empCode);
        if (employee) {
          this.attendanceForm.patchValue({
            department: employee.department
          });
        }
      } else {
        this.attendanceForm.patchValue({
          department: ''
        });
      }
    });
  }

  private startTimeClock(): void {
    this.timeSubscription = interval(1000).subscribe(() => {
      this.attendanceForm.patchValue({
        time: this.getCurrentTime()
      });
      this.updateCurrentTime();
    });
  }

  private updateCurrentTime(): void {
    const now = new Date();
    this.currentTime = this.getCurrentTime();
    this.currentDate = now;
  }

  private getTodayDate(): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private getCurrentTime(): string {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  }

  private todayDateValidator(control: AbstractControl): { [key: string]: any } | null {
    if (!control.value) return null;

    const selectedDate = new Date(control.value);
    const today = new Date();

    selectedDate.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);

    if (selectedDate.getTime() !== today.getTime()) {
      return { invalidDate: true };
    }

    return null;
  }

  isFieldInvalid(fieldName: string): boolean {
    const field = this.attendanceForm.get(fieldName);
    return !!(field && field.invalid && (field.dirty || field.touched));
  }

  onSubmit(): void {
    if (this.attendanceForm.invalid) {
      Object.keys(this.attendanceForm.controls).forEach(key => {
        const control = this.attendanceForm.get(key);
        if (control && control.invalid) {
          control.markAsTouched();
        }
      });
      return;
    }

    this.isSubmitting = true;
    this.clearMessages();

    setTimeout(() => {
      try {
        const formValue = this.attendanceForm.getRawValue();
        const employee = this.employees.find(e => e.code === formValue.empCode);

        if (!employee) {
          throw new Error('Employee not found');
        }

        // Check for existing record
        let existingRecord = this.todayRecords.find(r =>
          r.empCode === formValue.empCode && r.date === formValue.date
        );

        if (existingRecord) {
          // Update existing record
          if (formValue.clockType === 'clockIn') {
            if (existingRecord.clockIn) {
              throw new Error('Clock In already recorded for this employee today');
            }
            existingRecord.clockIn = formValue.time.substring(0, 5);
          } else {
            if (existingRecord.clockOut) {
              throw new Error('Clock Out already recorded for this employee today');
            }
            existingRecord.clockOut = formValue.time.substring(0, 5);
          }

          // Recalculate metrics
          this.updateRecordMetrics(existingRecord);
        } else {
          // Create new record
          const newRecord: AttendanceRecord = {
            id: this.generateId(),
            empCode: formValue.empCode,
            employee: employee.name,
            department: employee.department,
            date: formValue.date,
            clockIn: formValue.clockType === 'clockIn' ? formValue.time.substring(0, 5) : '',
            clockOut: formValue.clockType === 'clockOut' ? formValue.time.substring(0, 5) : '',
            lateCheckIn: '00:00',
            totalWorkHours: '00:00',
            overTime: '00:00',
            remarks: formValue.remarks
          };

          this.updateRecordMetrics(newRecord);
          this.todayRecords.push(newRecord);
        }

        this.saveToStorage();
        this.successMessage = `Attendance ${formValue.clockType === 'clockIn' ? 'Clock In' : 'Clock Out'} recorded successfully for ${employee.name}`;
        this.resetForm();
      } catch (error: any) {
        this.errorMessage = error.message || 'Failed to save attendance record';
      } finally {
        this.isSubmitting = false;
      }
    }, 500);
  }

  private updateRecordMetrics(record: AttendanceRecord): void {
    // Calculate late check-in
    if (record.clockIn) {
      const clockInTime = this.timeToMinutes(record.clockIn);
      const standardTime = this.timeToMinutes(this.STANDARD_WORK_START);

      if (clockInTime > standardTime) {
        const lateMinutes = clockInTime - standardTime;
        record.lateCheckIn = this.minutesToTime(lateMinutes);
      } else {
        record.lateCheckIn = '00:00';
      }
    }

    // Calculate total work hours and overtime
    if (record.clockIn && record.clockOut) {
      const clockInMinutes = this.timeToMinutes(record.clockIn);
      const clockOutMinutes = this.timeToMinutes(record.clockOut);

      const totalMinutes = clockOutMinutes - clockInMinutes;
      record.totalWorkHours = this.minutesToTime(totalMinutes);

      const standardMinutes = this.STANDARD_WORK_HOURS * 60;
      if (totalMinutes > standardMinutes) {
        const overtimeMinutes = totalMinutes - standardMinutes;
        record.overTime = this.minutesToTime(overtimeMinutes);
      } else {
        record.overTime = '00:00';
      }
    }
  }

  private timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  }

  private minutesToTime(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  resetForm(): void {
    this.attendanceForm.reset({
      empCode: '',
      department: '',
      date: this.getTodayDate(),
      clockType: '',
      time: this.getCurrentTime(),
      remarks: ''
    });
    this.clearMessages();
  }

  deleteRecord(id: string): void {
    if (confirm('Are you sure you want to delete this record?')) {
      this.todayRecords = this.todayRecords.filter(r => r.id !== id);
      this.saveToStorage();
      this.successMessage = 'Record deleted successfully';
      this.clearMessagesAfterDelay();
    }
  }

  private generateId(): string {
    return `ATT_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private saveToStorage(): void {
    const allRecords = this.loadAllRecordsFromStorage();

    // Remove today's records and add updated ones
    const otherRecords = allRecords.filter(r => r.date !== this.getTodayDate());
    const updatedRecords = [...otherRecords, ...this.todayRecords];

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(updatedRecords));
  }

  private loadRecordsFromStorage(): void {
    const allRecords = this.loadAllRecordsFromStorage();
    this.todayRecords = allRecords.filter(r => r.date === this.getTodayDate());
  }

  private loadAllRecordsFromStorage(): AttendanceRecord[] {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Error loading records from storage:', error);
      return [];
    }
  }

  private clearMessages(): void {
    this.successMessage = '';
    this.errorMessage = '';
  }

  private clearMessagesAfterDelay(): void {
    setTimeout(() => {
      this.clearMessages();
    }, 5000);
  }

  // Additional helper methods for the enhanced UI
  getBhutaneseEmployees(): Employee[] {
    const bhutaneseNames = [
      'Karma Dorji', 'Tshering Wangmo', 'Ugyen Tenzin', 'Dechen Pema',
      'Sonam Tshering', 'Pema Lhamo', 'Kinley Dorji', 'Namgay Wangchuk',
      'Yangchen Dolma', 'Jigme Namgyel', 'Jigme Gyeltshen', 'Dorji Wangchuk'
    ];
    return this.employees.filter(emp =>
      bhutaneseNames.some(name => emp.name.includes(name))
    );
  }

  getNepaleseEmployees(): Employee[] {
    const bhutaneseNames = [
      'Karma Dorji', 'Tshering Wangmo', 'Ugyen Tenzin', 'Dechen Pema',
      'Sonam Tshering', 'Pema Lhamo', 'Kinley Dorji', 'Namgay Wangchuk',
      'Yangchen Dolma', 'Jigme Namgyel', 'Jigme Gyeltshen', 'Dorji Wangchuk'
    ];
    return this.employees.filter(emp =>
      !bhutaneseNames.some(name => emp.name.includes(name))
    );
  }

  getTodayClockIns(): number {
    return this.todayRecords.filter(r => r.clockIn).length;
  }

  getTodayClockOuts(): number {
    return this.todayRecords.filter(r => r.clockOut).length;
  }

  getLateCheckins(): number {
    return this.todayRecords.filter(r => r.lateCheckIn !== '00:00').length;
  }

  getPendingCheckouts(): number {
    return this.todayRecords.filter(r => r.clockIn && !r.clockOut).length;
  }

  getStatus(record: AttendanceRecord): string {
    if (record.clockIn && record.clockOut) {
      return 'Complete';
    } else if (record.clockIn && !record.clockOut) {
      return 'Active';
    } else {
      return 'Pending';
    }
  }

  getStatusClass(record: AttendanceRecord): string {
    const status = this.getStatus(record);
    return status.toLowerCase();
  }

  getInitials(name: string): string {
    return name.split(' ')
      .map(part => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }

  editRecord(record: AttendanceRecord): void {
    // Pre-fill form with record data for editing
    this.attendanceForm.patchValue({
      empCode: record.empCode,
      department: record.department,
      date: record.date,
      remarks: record.remarks
    });

    // Scroll to form
    window.scrollTo({ top: 200, behavior: 'smooth' });

    this.errorMessage = '';
    this.successMessage = 'Record loaded for editing. Make changes and save.';
    this.clearMessagesAfterDelay();
  }

  refreshData(): void {
    this.loadRecordsFromStorage();
    this.successMessage = 'Data refreshed successfully';
    this.clearMessagesAfterDelay();
  }

  exportToCSV(): void {
    if (this.todayRecords.length === 0) {
      this.errorMessage = 'No data to export';
      this.clearMessagesAfterDelay();
      return;
    }

    const headers = ['Emp Code', 'Employee', 'Department', 'Date', 'Clock In', 'Clock Out', 'Late Check-in', 'Total Hours', 'Overtime'];
    const rows = this.todayRecords.map(record => [
      record.empCode,
      record.employee,
      record.department,
      record.date,
      record.clockIn || '',
      record.clockOut || '',
      record.lateCheckIn,
      record.totalWorkHours,
      record.overTime
    ]);

    let csvContent = headers.join(',') + '\n';
    rows.forEach(row => {
      csvContent += row.map(cell => `"${cell}"`).join(',') + '\n';
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `attendance_${this.getTodayDate()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    this.successMessage = 'Data exported successfully';
    this.clearMessagesAfterDelay();
  }
}
