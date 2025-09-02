import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams, HttpHeaders } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { environment } from 'src/environments/environment';
import { catchError, throwError } from 'rxjs';

interface PayrollData {
  empId: string;
  empCode: string;
  firstName: string;
  lastName: string;
  orgName: string;
  gender: string | null;
  lwp: number;
  gis: number;
  gpf: number;
  tds: number;
  cidNumber: string | null;
  middleName: string | null;
  netSalary: number;
  nationality: string;
  hireDate: string | null;
  paymentReference: string;
  grossSalary: number;
  otherDeduction: number;
  taxDeduction: number;
  benefits: number;
  allowance: number;
  payrollId: string;
  totalDeductions: number;
  paymentStatus: string;
  statutoryContributions: number;
  salaryMonth: string;
  basic: number;
  healthTax: number;
  branchId: string;
  deptId: string;
  officeAdvance?: number;
  bankLoan?: number;
  recovery?: number;
}

interface Branch {
  branchId: string;
  branchName: string;
  branchCode: string;
  dzongkhag: string;
  thromde: string;
  operationalStatus: boolean;
}

interface Department {
  dept_id: string;
  dept_name: string;
  dept_code: string;
  branch_id: string;
}

@Component({
  selector: 'app-salary-details',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './salary-details.component.html',
  styleUrl: './salary-details.component.scss'
})
export class SalaryDetailsComponent implements OnInit {
  payrolls: PayrollData[] = [];
  filteredPayrolls: PayrollData[] = [];
  loading = false;
  error = '';
  branches: Branch[] = [];
  filteredDepartments: Department[] = [];
  selectedBranchId: string = '';
  selectedDepartmentId: string = '';

  private readonly branchApiUrl = `${environment.apiUrl}/api/v1/branches`;
  private readonly deptApiUrl = `${environment.apiUrl}/api/v1/departments`;
  
  // For filters
  months = [
    { value: '01', name: 'January' },
    { value: '02', name: 'February' },
    { value: '03', name: 'March' },
    { value: '04', name: 'April' },
    { value: '05', name: 'May' },
    { value: '06', name: 'June' },
    { value: '07', name: 'July' },
    { value: '08', name: 'August' },
    { value: '09', name: 'September' },
    { value: '10', name: 'October' },
    { value: '11', name: 'November' },
    { value: '12', name: 'December' }
  ];
  
  years: number[] = [];
  selectedMonth = '';
  selectedYear = '';
  searchTerm = '';

  @ViewChild('monthSelect') monthSelect!: ElementRef;
  @ViewChild('yearSelect') yearSelect!: ElementRef;
  @ViewChild('searchInput') searchInput!: ElementRef;

  private httpOptions = {
    headers: new HttpHeaders({ 'Content-Type': 'application/json' })
  };

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.initializeYears();
    this.setCurrentMonthYear();
    this.loadBranches().then(() => {
      this.fetchPayrollData();
    });
  }

  private loadBranches(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.http.get<Branch[]>(this.branchApiUrl, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            console.error('Error loading branches:', error);
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (branches: Branch[]) => {
            this.branches = branches;
            resolve();
          },
          error: (error) => reject(error)
        });
    });
  }

  // Load departments based on selected branch
  private loadDepartments(branchId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!branchId) {
        this.filteredDepartments = [];
        this.selectedDepartmentId = '';
        resolve();
        return;
      }

      const url = `${this.deptApiUrl}/branch/${branchId}`;
      this.http.get<{ success: boolean; data: Department[] }>(url, this.httpOptions)
        .pipe(
          catchError((error: HttpErrorResponse) => {
            console.error('Error loading departments:', error);
            reject(error);
            return throwError(() => error);
          })
        )
        .subscribe({
          next: (response: { success: boolean; data: Department[] }) => {
            if (response.success) {
              this.filteredDepartments = response.data;
            } else {
              this.filteredDepartments = [];
            }
            resolve();
          },
          error: (error) => reject(error)
        });
    });
  }

  // Handle branch change
  onBranchChange(branchId: string): void {
    this.selectedBranchId = branchId;
    this.selectedDepartmentId = ''; // Reset department when branch changes
    
    this.loadDepartments(branchId).then(() => {
      this.applyFilters();
    }).catch(error => {
      console.error('Error loading departments:', error);
      this.applyFilters();
    });
  }

  // Handle department change
  onDepartmentChange(departmentId: string): void {
    this.selectedDepartmentId = departmentId;
    this.applyFilters();
  }

  private initializeYears(): void {
    const currentYear = new Date().getFullYear();
    this.years = Array.from({length: 10}, (_, i) => currentYear - i);
  }

  private setCurrentMonthYear(): void {
    const currentDate = new Date();
    this.selectedMonth = (currentDate.getMonth() + 1).toString().padStart(2, '0');
    this.selectedYear = currentDate.getFullYear().toString();
  }

  fetchPayrollData(): void {
    this.loading = true;
    this.error = '';
    
    let params = new HttpParams();
    if (this.selectedMonth) params = params.set('month', this.selectedMonth);
    if (this.selectedYear) params = params.set('year', this.selectedYear);
    if (this.selectedBranchId) params = params.set('branchId', this.selectedBranchId);
    if (this.selectedDepartmentId) params = params.set('departmentId', this.selectedDepartmentId);
    
    this.http.get<PayrollData[]>(`${environment.payrollApiUrl}/api/payRoll/viewAllEmployeePayroll`, { params })
      .subscribe({
        next: (data) => {
          this.payrolls = data;
          this.applyFilters();
          this.loading = false;
        },
        error: (error: HttpErrorResponse) => {
          console.error('Error fetching payroll data:', error);
          this.error = error.message || 'Failed to load payroll data.';
          this.loading = false;
        }
      });
  }

  onSearch(searchTerm: string): void {
    this.searchTerm = searchTerm;
    this.applyFilters();
  }

  onMonthChange(month: string): void {
    this.selectedMonth = month;
    this.fetchPayrollData();
  }

  onYearChange(year: string): void {
    this.selectedYear = year;
    this.fetchPayrollData();
  }

  private applyFilters(): void {
    let filtered = [...this.payrolls];
    
    // Apply branch filter
    if (this.selectedBranchId) {
      filtered = filtered.filter(payroll => 
        payroll.branchId === this.selectedBranchId
      );
    }
    
    // Apply department filter
    if (this.selectedDepartmentId) {
      filtered = filtered.filter(payroll => 
        payroll.deptId === this.selectedDepartmentId
      );
    }
    
    // Apply search filter
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(payroll => 
        payroll.empCode.toLowerCase().includes(term) ||
        payroll.firstName.toLowerCase().includes(term) ||
        payroll.lastName.toLowerCase().includes(term)
      );
    }
    
    this.filteredPayrolls = filtered;
  }

  // Add the missing methods that are called in the template
  getTotalNetPay(): number {
    return this.filteredPayrolls.reduce((total, payroll) => total + payroll.netSalary, 0);
  }

  getAverageSalary(): number {
    if (this.filteredPayrolls.length === 0) return 0;
    return this.getTotalNetPay() / this.filteredPayrolls.length;
  }

  calculateActualPay(payroll: PayrollData): number {
    return payroll.basic + payroll.allowance;
  }

  calculateTaxableIncome(payroll: PayrollData): number {
    return payroll.grossSalary - payroll.gpf - payroll.gis;
  }

  calculateNetIncome(payroll: PayrollData): number {
    return this.calculateTaxableIncome(payroll) - payroll.tds;
  }

  getHealthTax(payroll: PayrollData): number {
    return payroll.healthTax || 0;
  }

  getOfficeAdvance(payroll: PayrollData): number {
    return payroll.officeAdvance || 0;
  }

  getBankLoan(payroll: PayrollData): number {
    return payroll.bankLoan || 0;
  }

  getRecovery(payroll: PayrollData): number {
    return payroll.recovery || 0;
  }

  viewDetails(payroll: PayrollData): void {
    console.log('View details for:', payroll);
    // Implement navigation to detail page or open modal
  }

  downloadSlip(payroll: PayrollData): void {
    console.log('Download payslip for:', payroll);
    // Implement download functionality
  }

  // Utility function to format currency with Bhutanese Nu.
  formatCurrency(value: number): string {
    return `Nu. ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}