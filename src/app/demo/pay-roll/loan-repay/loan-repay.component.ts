import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule, HttpParams, HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError, finalize, map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import * as XLSX from 'xlsx';
import { FilterService } from 'src/app/services/payrollfilterservice';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridApi, GridReadyEvent } from 'ag-grid-community';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';

// Register AG Grid modules
ModuleRegistry.registerModules([AllCommunityModule]);

// Interfaces
interface PaymentLetter {
  empCode: string;
  name: string;
  accountNumber: string;
  amount: number;
  status: string;
  empId?: string;
  deptName?: string;
  loanAccountNumber?: string;
}

interface PayrollData {
  empId: string;
  empCode: string;
  lastName: string;
  firstName: string;
  otherDeduction: number;
  taxDeducted: number;
  grossSalary: number;
  paymentReference: string;
  statutoryContributions: number;
  salaryMonth: string;
  benefits: number;
  healthTax: number;
  paymentStatus: string;
  allowance: number;
  totalDeductions: number;
  payrollId: string;
  nationality: string;
  middleName: string | null;
  cidNumber: string | null;
  hireDate: string;
  netSalary: number;
  gender: string;
  basic: number;
  tds: number;
  gis: number;
  gpf: number;
  lwp: number;
  orgName: string;
  branchId: string;
  deptId?: string;
  deptName?: string;
  loan: number;
}

interface EmployeeData {
  employee: {
    empId: string;
    orgId: string;
    branchId: string;
    deptId: string;
    positionId: string;
    gradeId: string;
    empCode: string;
    firstName: string;
    middleName: string;
    lastName: string;
    dateOfBirth: string;
    gender: string;
    maritalStatus: string;
    bloodGroup: string;
    nationality: string;
    socialSecurityNumber: string;
    cidNumber: string;
    hireDate: string;
    employmentStatus: string;
    employmentType: string;
    shiftId: string;
    createdDate: string;
    modifiedDate: string;
  };
  contacts: any[];
  addresses: any[];
  qualifications: any[];
  bankDetails: {
    bankDetailId: string;
    empId: string;
    bankName: string;
    branchName: string;
    accountNumber: string;
    accountType: string;
    ifscCode: string;
    isPrimaryAccount: boolean;
    accountHolderName: string;
    verificationStatus: string;
    createdDate: string;
    modifiedDate: string;
  }[];
  history: any[];
}

interface Department {
  dept_id?: string;
  id?: string;
  deptId?: string;
  dept_name?: string;
  name?: string;
}

interface Filters {
  branchId?: string;
  departmentId?: string;
  year?: string;
  month?: string;
  searchTerm?: string;
  payrolls?: PayrollData[];
  filteredPayrolls?: PayrollData[];
}

@Component({
  selector: 'app-loan-payment-letter',
  standalone: true,
  imports: [CommonModule, HttpClientModule, FormsModule, AgGridModule],
  templateUrl: './loan-repay.component.html',
  styleUrl: './loan-repay.component.scss'
})
export class LoanRepayComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private filterService = inject(FilterService);

  paymentLetters: PaymentLetter[] = [];
  loading = false;
  error = '';
  dataLoaded = false;
  minLoading = false;
  loadingProgress = 0;
  private loadingInterval: any;

  // Filter properties
  branchId = '';
  departmentId = '';
  year = '';
  month = '';
  searchTerm = '';
  allPayrolls: PayrollData[] = [];
  filteredPayrolls: PayrollData[] = [];

  // AG Grid
  rowData: any[] = [];
  private gridApi!: GridApi;
  columnDefs: ColDef[] = [
    { headerName: 'Employee ID', field: 'empCode', minWidth: 130, sortable: true, filter: true },
    { headerName: 'Name', field: 'name', flex: 1, minWidth: 200, sortable: true, filter: true },
    { headerName: 'Loan Account Number', field: 'loanAccountNumber', minWidth: 200, sortable: true, filter: true },
    { headerName: 'Loan Amount (Nu)', field: 'amount', minWidth: 150, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value), cellClass: 'text-right' }
  ];
  defaultColDef: ColDef = { resizable: true, sortable: true, filter: true };
  gridOptions = {
    pagination: true,
    paginationPageSize: 10,
    domLayout: 'autoHeight',
    rowSelection: 'single',
    animateRows: true
  } as const;

  private filterSubscription!: Subscription;
  private allDepartments: Department[] = [];

  ngOnInit(): void {
    this.subscribeToFilters();
    this.loadDepartments();
  }
  
  ngOnDestroy(): void {
    this.cleanupSubscriptions();
  }

  private subscribeToFilters(): void {
    this.filterSubscription = this.filterService.currentFilters.subscribe(
      filters => this.applyFilters(filters)
    );
    
    const currentFilters = this.filterService.getCurrentFilters();
    if (currentFilters && (currentFilters.year || currentFilters.payrolls?.length > 0)) {
      this.applyFilters(currentFilters);
    }
  }

  private cleanupSubscriptions(): void {
    if (this.filterSubscription) {
      this.filterSubscription.unsubscribe();
    }
    if (this.loadingInterval) {
      clearInterval(this.loadingInterval);
    }
  }

  private loadDepartments(): void {
    this.http.get<any>(`${environment.apiUrl}/api/v1/departments`)
      .pipe(
        catchError(err => {
          console.error('Failed to load departments:', err);
          return of({ data: [] });
        })
      )
      .subscribe(response => {
        if (response && Array.isArray(response)) {
          this.allDepartments = response;
        } else if (response?.data && Array.isArray(response.data)) {
          this.allDepartments = response.data;
        } else {
          console.warn('Unexpected departments response format:', response);
          this.allDepartments = [];
        }
      });
  }

  private applyFilters(filters: Filters): void {
    this.branchId = filters.branchId || '';
    this.departmentId = filters.departmentId || '';
    this.year = filters.year || '';
    this.month = filters.month || '';
    this.searchTerm = filters.searchTerm || '';
    
    if (filters.payrolls && filters.payrolls.length > 0) {
      this.allPayrolls = filters.payrolls;
      this.processFilteredPayrolls(filters.filteredPayrolls || filters.payrolls);
      this.dataLoaded = true;
      if (this.gridApi) {
        this.gridApi.setGridOption('quickFilterText', this.searchTerm);
      }
    } else if (this.year && this.month && !this.dataLoaded) {
      this.loadPayrollData();
    } else if (!this.year || !this.month) {
      this.paymentLetters = [];
      this.dataLoaded = true;
    }
  }

  private loadPayrollData(): void {
    if (!this.year || !this.month) {
      return;
    }

    this.startLoading();
    
    const formattedMonth = this.month.startsWith('0') ? this.month.substring(1) : this.month;
    let params = new HttpParams();
    if (formattedMonth) params = params.set('month', formattedMonth);
    if (this.year) params = params.set('year', this.year);
    
    this.http.get<any>(
      `${environment.payrollApiUrl}/api/payRoll/viewAllEmployeePayroll`,
      { params }
    )
    .pipe(
      catchError(err => {
        this.handleError(err);
        return of(null);
      }),
      finalize(() => this.finishLoading())
    )
    .subscribe(response => {
      if (!response) return;
      
      const payrollData = this.extractPayrollData(response);
      this.allPayrolls = payrollData;
      const filtered = this.applyPayrollFilters(payrollData);
      this.processFilteredPayrolls(filtered);
    });
  }

  private extractPayrollData(response: any): PayrollData[] {
    if (!response) return [];
    
    if (response.empId) {
      return [response];
    } else if (response.data && Array.isArray(response.data)) {
      return response.data;
    } else if (response.payrolls && Array.isArray(response.payrolls)) {
      return response.payrolls;
    } else if (Array.isArray(response)) {
      return response;
    }
    
    return [];
  }

  private applyPayrollFilters(payrolls: PayrollData[]): PayrollData[] {
    let filtered = payrolls.filter(payroll => (payroll.loan || 0) > 0);
    
    if (this.branchId) {
      filtered = filtered.filter(payroll => payroll.branchId === this.branchId);
    }
    
    if (this.departmentId) {
      filtered = filtered.filter(payroll => payroll.deptId === this.departmentId);
    }
    
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(payroll => 
        payroll.empCode.toLowerCase().includes(term) ||
        payroll.firstName.toLowerCase().includes(term) ||
        payroll.lastName.toLowerCase().includes(term) ||
        (payroll.deptName && payroll.deptName.toLowerCase().includes(term))
      );
    }
    
    return filtered;
  }

  private processFilteredPayrolls(payrollData: PayrollData[]): void {
    if (!payrollData || payrollData.length === 0) {
      this.paymentLetters = [];
      return;
    }

    const employeeRequests = payrollData.map(payroll => 
      this.http.get<EmployeeData>(
        `${environment.apiUrl}/api/v1/employees/${payroll.empId}`
      ).pipe(
        catchError(err => {
          console.error(`Error fetching employee data for ${payroll.empId}:`, err);
          return of(null);
        }),
        map(employeeData => ({ payroll, employeeData }))
      )
    );

    forkJoin(employeeRequests).subscribe(results => {
      const processedData: PaymentLetter[] = [];
      
      results.forEach(({ payroll, employeeData }) => {
        if (!employeeData) return;
        
        const { accountNumber, loanAccountNumber } = this.extractBankDetails(employeeData);
        if (!loanAccountNumber) return; // Skip employees without loan accounts
        
        const deptName = this.getDepartmentName(payroll);
        const fullName = this.getFullName(payroll);
        
        processedData.push({
          empCode: payroll.empCode,
          name: fullName,
          accountNumber,
          loanAccountNumber,
          amount: payroll.loan || 0,
          status: payroll.paymentStatus || 'Unknown',
          empId: payroll.empId,
          deptName
        });
      });
      
      // Sort by employee code in ascending order
      this.paymentLetters = processedData.sort((a, b) => 
        a.empCode.localeCompare(b.empCode)
      );
      this.syncRowData();
    });
  }

  private extractBankDetails(employeeData: EmployeeData): { 
    accountNumber: string; 
    loanAccountNumber: string 
  } {
    let accountNumber = 'N/A';
    let loanAccountNumber = 'N/A';
    
    if (employeeData.bankDetails && employeeData.bankDetails.length > 0) {
      // Find primary account for regular payment
      const primaryAccount = employeeData.bankDetails.find(detail => detail.isPrimaryAccount);
      if (primaryAccount) {
        accountNumber = primaryAccount.accountNumber || 'N/A';
      }
      
      // Find loan account
      const loanAccount = employeeData.bankDetails.find(detail => 
        detail.accountType && detail.accountType.toLowerCase() === 'loan'
      );
      
      if (loanAccount) {
        loanAccountNumber = loanAccount.accountNumber || 'N/A';
      }
    }
    
    return { accountNumber, loanAccountNumber };
  }

  private getDepartmentName(payroll: PayrollData): string {
    if (payroll.deptName) return payroll.deptName;
    
    if (payroll.deptId) {
      const dept = this.allDepartments.find(d => 
        d.dept_id === payroll.deptId || d.id === payroll.deptId || d.deptId === payroll.deptId
      );
      if (dept) {
        return dept.dept_name || dept.name || 'Unknown Department';
      }
    }
    
    return 'Unknown Department';
  }

  private getFullName(payroll: PayrollData): string {
    return `${payroll.firstName} ${payroll.middleName || ''} ${payroll.lastName}`
      .trim().replace(/\s+/g, ' ');
  }

  private startLoading(): void {
    this.loading = true;
    this.minLoading = true;
    this.loadingProgress = 0;
    this.error = '';
    
    this.loadingInterval = setInterval(() => {
      if (this.loadingProgress < 90) {
        this.loadingProgress += 10;
      }
    }, 300);
  }

  private finishLoading(): void {
    clearInterval(this.loadingInterval);
    this.loadingProgress = 100;
    
    setTimeout(() => {
      this.loading = false;
      this.minLoading = false;
      this.dataLoaded = true;
    }, 300);
  }

  private handleError(err: HttpErrorResponse): void {
    console.error('Error in Loan Payment Letter component:', err);
    
    const errorMessages: { [key: number]: string } = {
      400: 'Invalid request. Please check the selected date parameters.',
      404: 'Payroll data not found for the selected period.',
      500: 'Server error. Please try again later.'
    };
    
    this.error = errorMessages[err.status] || 
      (err.status === 0 
        ? 'Cannot connect to the server. Please check if the API server is running.'
        : 'Failed to load loan payment data. Please try again later.'
      );
    
    this.paymentLetters = [];
  }

  getTotalAmount(): number {
    return this.paymentLetters.reduce((total, letter) => total + (letter.amount || 0), 0);
  }

  async exportToExcel(): Promise<void> {
    try {
      if (this.paymentLetters.length === 0) {
        alert('No data to export');
        return;
      }

      const wb = XLSX.utils.book_new();
      const ws = this.generateExcelWorksheet();
      
      XLSX.utils.book_append_sheet(wb, ws, 'Loan Payment Letter');
      
      const fileName = `Loan_Payment_Letter_${this.getMonthName()}_${this.year}.xlsx`;
      XLSX.writeFile(wb, fileName);
      
    } catch (error) {
      console.error('Error generating Excel file:', error);
      alert('Error generating Excel file. Please try again.');
    }
  }
  
  private generateExcelWorksheet(): XLSX.WorkSheet {
    const monthName = this.getMonthName();
    const currentDate = new Date();
    const formattedDate = `${currentDate.getDate().toString().padStart(2, '0')}.${(currentDate.getMonth() + 1).toString().padStart(2, '0')}.${currentDate.getFullYear()}`;
    const totalAmount = this.getTotalAmount();
    
    const data = [
      ['NGN/Acct-Loan-' + monthName + '-' + this.year + '/008', '', '', formattedDate],
      [''],
      ['To,'],
      [''],
      ['The Vice President'],
      ['Druk PNB Bank Ltd.'],
      ['Thimphu'],
      [''],
      ['Sub:   Loan Repayment for ' + monthName + ' ' + this.year],
      [''],
      ['Sir,'],
      ['Please find cheque No. ................... dt. ...................... amounting to'],
      ['Nu. ' + this.formatNumberWithCommas(totalAmount) + ', kindly credit this amount towards Loan repayment of'],
      ['our staff mention below.'],
      [''],
      ['Employee ID', 'Name', 'Loan Account Number', 'Amount'],
      ...this.paymentLetters.map(letter => [
        letter.empCode,
        letter.name,
        letter.loanAccountNumber,
        this.formatNumberWithCommas(letter.amount)
      ]),
      [
        '',
        'Total',
        '',
        this.formatNumberWithCommas(totalAmount)
      ],
      ['(Ngultrum ' + this.numberToWords(totalAmount) + ' )only']
    ];
    
    const ws = XLSX.utils.aoa_to_sheet(data);
    
    const colWidths = [
      { wch: 15 },
      { wch: 25 },
      { wch: 20 },
      { wch: 15 }
    ];
    ws['!cols'] = colWidths;
    
    return ws;
  }
  
  private getMonthName(): string {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return monthNames[parseInt(this.month) - 1] || 'Unknown';
  }
  
  private formatNumberWithCommas(value: number): string {
    return value.toFixed(2).replace(/\d(?=(\d{3})+\.)/g, '$&,');
  }
  
  private numberToWords(num: number): string {
    const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    const teens = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    
    if (num === 0) return 'zero';
    
    let words = '';
    
    if (num >= 1000) {
      words += this.numberToWords(Math.floor(num / 1000)) + ' thousand ';
      num %= 1000;
    }
    
    if (num >= 100) {
      words += ones[Math.floor(num / 100)] + ' hundred ';
      num %= 100;
    }
    
    if (num >= 20) {
      words += tens[Math.floor(num / 10)] + ' ';
      num %= 10;
    } else if (num >= 10) {
      words += teens[num - 10] + ' ';
      num = 0;
    }
    
    if (num > 0) {
      words += ones[num] + ' ';
    }
    
    return words.trim();
  }

  loadData(): void {
    this.loadPayrollData();
  }

  // AG Grid helpers
  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridApi.setGridOption('paginationPageSize', 10);
    this.gridApi.setGridOption('quickFilterText', this.searchTerm);
  }

  private syncRowData(): void {
    this.rowData = this.paymentLetters;
    if (this.gridApi) {
      this.gridApi.refreshCells({ force: true });
    }
  }

  private formatCurrency(value: any): string {
    const num = Number(value || 0);
    return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}