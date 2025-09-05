import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { Router, NavigationEnd, ActivatedRoute, RouterLink, RouterModule } from '@angular/router';
import { filter } from 'rxjs/operators';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpClientModule, HttpParams, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { environment } from 'src/environments/environment';
import { catchError, throwError } from 'rxjs';
import { saveAs } from 'file-saver';
import { FilterService, FilterState } from 'src/app/services/payrollfilterservice';
// const XLSX = require('xlsx');
import * as XLSX from "xlsx-js-style";
import { toWords } from "number-to-words";
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridApi, GridReadyEvent } from 'ag-grid-community';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';

// Register AG Grid modules
ModuleRegistry.registerModules([AllCommunityModule]);

interface Branch {
  branchId: string;
  branchName: string;
  branchCode: string;
  dzongkhag: string;
  thromde: string;
  operationalStatus: boolean;
  organizationName: string;
}

interface Department {
  dept_id?: string;
  id?: string;
  deptId?: string;
  dept_name?: string;
  name?: string;
  branch_id?: string;
  branchId?: string;
  [key: string]: any;
}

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
  deptName?: string;
  officeAdvance: number;
  office_advance?: number;
  bankLoan?: number;
  recovery?: number;
  revenueRtNumber?:string;
  actualPay?: number;
  loan?: number;
}

// Employee interface based on the API response
interface Employee {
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

@Component({
  selector: 'app-pay-roll',
  standalone: true,
  imports: [
    CommonModule, 
    FormsModule, 
    RouterLink, 
    RouterModule, 
    HttpClientModule,
    AgGridModule
  ],
  templateUrl: './pay-roll.component.html',
  styleUrls: ['./pay-roll.component.scss']
})
export class PayRollComponent implements OnInit {
  // Payroll data properties
  payrolls: PayrollData[] = [];
  filteredPayrolls: PayrollData[] = [];
  loading = false;
  error = '';
  
  // Branch and department properties
  branches: Branch[] = [];
  allDepartments: Department[] = [];
  filteredDepartments: Department[] = [];
  selectedBranchId: string = '';
  selectedDepartmentId: string = '';
  
  // Filter properties
  searchTerm = '';
  selectedYear: string;
  selectedMonth: string;
  isGeneratingPayroll: boolean = false;
  
  // Employee data mapping
  employeeDeptMap: Map<string, string> = new Map();
  employeeBranchMap: Map<string, string> = new Map();
  employeeDetailsMap: Map<string, Employee> = new Map();

   showRevenueRtPopup: boolean = false;
  revenueRtNumber: string = '';
  isSubmitting: boolean = false;
  // Date filter options
  years: string[] = [];
  months: { value: string; name: string }[] = [];
    private latestSalaryMonthFromDB: Date | null = null;

  private debugMode: boolean = !environment.production;

  // API URLs
  private readonly deptApiUrl = `${environment.apiUrl}/api/v1/departments`;
  private readonly branchApiUrl = `${environment.apiUrl}/api/v1/branches`;
  private readonly employeeApiUrl = `${environment.apiUrl}/api/v1/employees`;
  private readonly payrollApiUrl = `${environment.payrollApiUrl}/api/payRoll/viewAllEmployeePayroll`;

  // HTTP options
  private httpOptions = {
    headers: new HttpHeaders({ 'Content-Type': 'application/json' })
  };

  @ViewChild('branchSelect') branchSelect!: ElementRef;
  @ViewChild('deptSelect') deptSelect!: ElementRef;
  @ViewChild('monthSelect') monthSelect!: ElementRef;
  @ViewChild('yearSelect') yearSelect!: ElementRef;
  @ViewChild('searchInput') searchInput!: ElementRef;
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;

  // Track active tab
  activeTab: string = 'master';

  // AG Grid
  private gridApi!: GridApi;
  rowData: any[] = [];
  columnDefs: ColDef[] = [
    { headerName: 'Employee ID', field: 'empCode', minWidth: 130, sortable: true, filter: true },
    { headerName: 'Employee', field: 'employeeName', flex: 1, minWidth: 180, sortable: true, filter: true,
      valueGetter: (p) => `${p.data.firstName || ''} ${p.data.middleName || ''} ${p.data.lastName || ''}`.replace(/\s+/g, ' ').trim() },
    { headerName: 'Basic Pay', field: 'basic', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'Actual Pay', field: 'actualPay', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'Allowance', field: 'allowance', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'Total Income', field: 'grossSalary', minWidth: 130, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'P.Fund', field: 'gpf', minWidth: 110, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'GIS', field: 'gis', minWidth: 100, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'Income for Taxation', field: 'incomeForTax', minWidth: 160, sortable: true, filter: 'agNumberColumnFilter',
      valueGetter: (p) => this.calculateTaxableIncome(p.data), valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'Net Income', field: 'netIncome', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
      valueGetter: (p) => this.calculateNetIncome(p.data), valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'Salary Tax', field: 'tds', minWidth: 110, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'Health Tax', field: 'healthTax', minWidth: 110, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'Office Advance', field: 'officeAdvance', minWidth: 140, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(this.getOfficeAdvance(p.data)) },
    { headerName: 'Bank Loan', field: 'loan', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(this.getBankLoan(p.data)) },
    { headerName: 'Recovery', field: 'recovery', minWidth: 110, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(this.getRecovery(p.data)) },
    { headerName: 'Net Pay', field: 'netSalary', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value) },
    { headerName: 'Status', field: 'paymentStatus', width: 120, sortable: true, filter: true,
      cellRenderer: (params: any) => {
        const status = params.value || '';
        const processed = status === 'PROCESSED';
        const cls = processed ? 'processed' : 'pending';
        return `<span class="status-badge ${cls}">${status}</span>`;
      }
    },
    { headerName: 'Action', field: 'actions', width: 190, pinned: 'right', sortable: false, filter: false,
      cellRenderer: (params: any) => `
        <div class="action-cell">
          <button class="view-btn view-tds-btn" data-action="view-tds" data-emp-id="${params.data.empId}">
            View TDS
          </button>
          <button class="view-btn view-salary-btn" data-action="view-payslip" data-emp-id="${params.data.empId}">
            View Payslip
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

  constructor(
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute,
    private filterService: FilterService // Add this
  ) {
    const { defaultYear, defaultMonth } = this.getDefaultDateFilter();
    this.selectedYear = defaultYear;
    this.selectedMonth = defaultMonth;
    
    // Set initial active tab based on current route
    this.setActiveTabFromRoute();
    
    // Subscribe to route changes
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => {
      this.setActiveTabFromRoute();
    });
  }

   ngOnInit() {
  // First fetch the latest salary month from DB
  this.fetchLatestSalaryMonth().then(() => {
    // Then initialize years and months based on the fetched data
    this.initializeYears();
    this.initializeMonths();
    
    // Set default year and month based on the latest salary month
    this.setDefaultDateFilter();
    
    // Now load all other data
    this.loadBranches();
    this.loadDepartments();
    this.fetchAllEmployees();
  }).catch(error => {
    console.error('Failed to fetch latest salary month:', error);
    // Fallback initialization if fetching fails
    this.initializeYears();
    this.initializeMonths();
    this.setDefaultDateFilter();
    this.loadBranches();
    this.loadDepartments();
    this.fetchAllEmployees();
  });
  
  // Check if we need to update the date filter daily
  setInterval(() => {
    this.checkAndUpdateDateFilter();
  }, 24 * 60 * 60 * 1000);
}
private fetchLatestSalaryMonth(): Promise<void> {
  return new Promise((resolve, reject) => {
    this.http.get<any>(`${environment.payrollApiUrl}/api/payRoll/latestSalaryMonth`)
      .pipe(
        catchError(error => {
          console.warn('Latest salary month endpoint not available, using current date as fallback');
          this.latestSalaryMonthFromDB = null;
          resolve();
          return throwError(() => error);
        })
      )
      .subscribe({
        next: (response) => {
          try {
            if (response && response.salaryMonth) {
              this.latestSalaryMonthFromDB = new Date(response.salaryMonth);
            } else if (response && response.data && response.data.salaryMonth) {
              this.latestSalaryMonthFromDB = new Date(response.data.salaryMonth);
            }
            resolve();
          } catch (error) {
            console.error('Error parsing latest salary month:', error);
            resolve();
          }
        },
        error: (err) => {
          console.warn('Failed to fetch latest salary month, using fallback:', err);
          this.latestSalaryMonthFromDB = null;
          resolve();
        }
      });
  });
}
  // Fetch all employees to get department and branch information
fetchAllEmployees(): void {
  if (this.debugMode) {
    console.log('Fetching employees from:', this.employeeApiUrl);
  }
  
  this.http.get<any>(this.employeeApiUrl).subscribe({
    next: (response) => {
      if (this.debugMode) {
        console.log('Employees API response:', response);
      }
      
      // Handle different response formats
      let employees: any[] = [];
      
      if (response && Array.isArray(response)) {
        employees = response;
      } else if (response?.data && Array.isArray(response.data)) {
        employees = response.data;
      } else if (response?.employees && Array.isArray(response.employees)) {
        employees = response.employees;
      } else {
        console.warn('Unexpected employees response format:', response);
      }
      
      // Create maps for employee department and branch information
      employees.forEach(emp => {
        const employeeData = emp.employee || emp;
        if (employeeData && employeeData.empId) {
          this.employeeDeptMap.set(employeeData.empId, employeeData.deptId);
          this.employeeBranchMap.set(employeeData.empId, employeeData.branchId);
          this.employeeDetailsMap.set(employeeData.empId, emp);
        }
      });
      
      // Now fetch payroll data
      this.fetchPayrollData();
    },
    error: (err) => {
      console.error('Failed to load employee information:', err);
      // Even if this fails, continue with payroll data fetch
      this.fetchPayrollData();
    }
  });
}
private initializeMonths(): void {
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  
  // First, set empty months array
  this.months = [];
  
  // If we have payroll data, extract unique months
  if (this.payrolls && this.payrolls.length > 0) {
    const uniqueMonths = new Set<string>();
    
    this.payrolls.forEach(payroll => {
      if (payroll.salaryMonth) {
        const date = new Date(payroll.salaryMonth);
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        uniqueMonths.add(month);
      }
    });
    
    // Convert Set to array and sort
    const availableMonths = Array.from(uniqueMonths).sort();
    
    // Create month objects for available months
    this.months = availableMonths.map(monthValue => {
      const monthIndex = parseInt(monthValue) - 1;
      return {
        value: monthValue,
        name: monthNames[monthIndex]
      };
    });
  } else {
    // Fallback: if no payroll data, show all months
    for (let i = 1; i <= 12; i++) {
      this.months.push({
        value: i.toString().padStart(2, '0'),
        name: monthNames[i - 1]
      });
    }
  }
}

  // Set default year and month based on the latest salary month
  private setDefaultDateFilter(): void {
    let defaultYear: string;
    let defaultMonth: string;
    
    if (this.latestSalaryMonthFromDB) {
      // Get the previous month from the latest available month
      const dbYear = this.latestSalaryMonthFromDB.getFullYear();
      let dbMonth = this.latestSalaryMonthFromDB.getMonth(); // 0-indexed
      
      // Calculate previous month
      let prevYear = dbYear;
      let prevMonth = dbMonth - 1; // Since getMonth() is 0-indexed
      
      if (prevMonth < 0) {
        prevMonth = 11;
        prevYear = dbYear - 1;
      }
      
      defaultYear = prevYear.toString();
      defaultMonth = (prevMonth + 1).toString().padStart(2, '0');
    } else {
      // Fallback: use previous month from current date
      const now = new Date();
      let prevYear = now.getFullYear();
      let prevMonth = now.getMonth() - 1; // 0-indexed
      
      if (prevMonth < 0) {
        prevMonth = 11;
        prevYear = now.getFullYear() - 1;
      }
      
      defaultYear = prevYear.toString();
      defaultMonth = (prevMonth + 1).toString().padStart(2, '0');
    }
    
    // Set the selected values
    this.selectedYear = defaultYear;
    this.selectedMonth = defaultMonth;
    
    console.log('Default date filter set to:', defaultYear, defaultMonth);
  }
  // Initialize years list
   private initializeYears(): void {
    const currentYear = new Date().getFullYear();
    let startYear = currentYear - 5; // Show last 5 years by default
    
    // If we have data from DB, adjust the range
    if (this.latestSalaryMonthFromDB) {
      const dbYear = this.latestSalaryMonthFromDB.getFullYear();
      startYear = Math.min(startYear, dbYear - 2); // Show 2 years before the DB year
    }
    
    this.years = Array.from(
      {length: currentYear - startYear + 1}, 
      (_, i) => (currentYear - i).toString()
    ).reverse();
  }

  // Method to calculate the default date filter
 private getDefaultDateFilter(): { defaultYear: string, defaultMonth: string } {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  
  // If we have payroll data, use the latest available month
  if (this.payrolls.length > 0) {
    const latestPayroll = this.payrolls.reduce((latest, current) => {
      if (!latest) return current;
      
      const latestDate = new Date(latest.salaryMonth);
      const currentDate = new Date(current.salaryMonth);
      
      return currentDate > latestDate ? current : latest;
    });
    
    if (latestPayroll.salaryMonth) {
      const salaryDate = new Date(latestPayroll.salaryMonth);
      return {
        defaultYear: salaryDate.getFullYear().toString(),
        defaultMonth: (salaryDate.getMonth() + 1).toString().padStart(2, '0')
      };
    }
  }
  
  // Default to previous month if no payroll data
  let targetMonth = currentMonth - 1;
  let targetYear = currentYear;
  
  if (targetMonth === 0) {
    targetMonth = 12;
    targetYear = currentYear - 1;
  }
  
  const monthString = targetMonth.toString().padStart(2, '0');
  
  return {
    defaultYear: targetYear.toString(),
    defaultMonth: monthString
  };
}
  // Method to check if we should update the filter based on date changes
  checkAndUpdateDateFilter(): void {
    const { defaultYear, defaultMonth } = this.getDefaultDateFilter();
    
    if (this.selectedYear !== defaultYear || this.selectedMonth !== defaultMonth) {
      this.selectedYear = defaultYear;
      this.selectedMonth = defaultMonth;
      this.fetchPayrollData();
    }
  }

  // Load branches
  loadBranches(): void {
    this.http.get<any>(this.branchApiUrl).subscribe({
      next: (response) => {
        if (response && Array.isArray(response)) {
          this.branches = response;
        } else if (response?.data) {
          this.branches = response.data;
        } else {
          console.warn('Unexpected branches response format:', response);
          this.branches = [];
        }
      },
      error: (err) => {
        console.error('Failed to load branches:', err);
        this.branches = [];
      }
    });
  }

  // Load departments
loadDepartments(): void {
  this.http.get<any>(this.deptApiUrl).subscribe({
    next: (response) => {
      console.log('Departments API response:', response);
      
      // Handle different response formats and normalize data
      let departments: any[] = [];
      
      if (response && Array.isArray(response)) {
        departments = response;
      } else if (response?.data && Array.isArray(response.data)) {
        departments = response.data;
      } else {
        console.warn('Unexpected departments response format:', response);
        departments = [];
      }
      
      // Normalize department objects to have consistent property names
      this.allDepartments = departments.map(dept => ({
        dept_id: dept.dept_id || dept.id || dept.deptId,
        dept_name: dept.dept_name || dept.name,
        branch_id: dept.branch_id || dept.branchId || dept.branchID
      }));
      
      this.updateDepartmentFilter();
    },
    error: (err) => {
      console.error('Failed to load departments:', err);
      this.allDepartments = [];
      this.filteredDepartments = [];
    }
  });
}
  // Load departments based on selected branch
 private updateDepartmentFilter(): void {
  if (!this.selectedBranchId) {
    this.filteredDepartments = this.allDepartments;
  } else {
    // Handle different possible field names for branch ID in department objects
    this.filteredDepartments = this.allDepartments.filter(dept => {
      // Check all possible branch ID property names
      const branchId = dept.branch_id || dept.branchId || dept.branchId;
      return branchId === this.selectedBranchId;
    });
  }
  
  console.log('Filtered departments:', this.filteredDepartments);
}

  // Handle branch change
 // Handle branch change
onBranchChange(branchId: string): void {
  this.selectedBranchId = branchId;
  this.selectedDepartmentId = '';
  this.updateDepartmentFilter();
  this.applyFilters();
  this.updateFilterService();
  
  // Reset department dropdown
  if (this.deptSelect) {
    this.deptSelect.nativeElement.value = '';
  }
}

  onDepartmentChange(departmentId: string): void {
    this.selectedDepartmentId = departmentId;
    this.applyFilters();
    this.updateFilterService();
  }
  // Handle year change
  onYearChange(year: string): void {
    this.selectedYear = year;
    this.fetchPayrollData();
    this.updateFilterService();
  }

  onMonthChange(month: string): void {
    this.selectedMonth = month;
    this.fetchPayrollData();
    this.updateFilterService();
  }

  onSearch(searchTerm: string): void {
    this.searchTerm = searchTerm;
    this.applyFilters();
    this.updateFilterService();
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchTerm);
    }
  }

  // Helper method to update the filter service
private updateFilterService(): void {
  const filterData = {
    branchId: this.selectedBranchId,
    departmentId: this.selectedDepartmentId,
    year: this.selectedYear,
    month: this.selectedMonth,
    searchTerm: this.searchTerm,
    payrolls: this.payrolls,
    filteredPayrolls: this.filteredPayrolls
  };
  
  this.filterService.updateFilters(filterData);
  
  if (!this.initialDataLoaded && this.payrolls.length > 0) {
    this.initialDataLoaded = true;
    console.log('Initial data loaded and filter service updated');
  }
}
private applyExternalFilters(filters: FilterState): void {
    // Only update if values are different to avoid infinite loops
    if (this.selectedBranchId !== filters.branchId) {
      this.selectedBranchId = filters.branchId;
      if (this.branchSelect) {
        this.branchSelect.nativeElement.value = filters.branchId;
      }
    }
    
    if (this.selectedDepartmentId !== filters.departmentId) {
      this.selectedDepartmentId = filters.departmentId;
      if (this.deptSelect) {
        this.deptSelect.nativeElement.value = filters.departmentId;
      }
    }
    
    if (this.selectedYear !== filters.year) {
      this.selectedYear = filters.year;
      if (this.yearSelect) {
        this.yearSelect.nativeElement.value = filters.year;
      }
    }
    
    if (this.selectedMonth !== filters.month) {
      this.selectedMonth = filters.month;
      if (this.monthSelect) {
        this.monthSelect.nativeElement.value = filters.month;
      }
    }
    
    if (this.searchTerm !== filters.searchTerm) {
      this.searchTerm = filters.searchTerm;
      if (this.searchInput) {
        this.searchInput.nativeElement.value = filters.searchTerm;
      }
    }
    
    this.applyFilters();
  }
  // Fetch payroll data
  // Fix the fetchPayrollData method
fetchPayrollData(): void {
  this.loading = true;
  this.error = '';
  
  // Format month to remove leading zero if needed (API specific)
  const formattedMonth = this.selectedMonth.startsWith('0') 
    ? this.selectedMonth.substring(1) 
    : this.selectedMonth;
  
  let params = new HttpParams();
  if (formattedMonth) params = params.set('month', formattedMonth);
  if (this.selectedYear) params = params.set('year', this.selectedYear);
  
  if (this.debugMode) {
    console.log('Fetching payroll from:', this.payrollApiUrl);
    console.log('With params:', {month: formattedMonth, year: this.selectedYear});
  }
  
  this.http.get<any>(this.payrollApiUrl, { params })
    .subscribe({
      next: (response) => {
        if (this.debugMode) {
          console.log('Payroll API response:', response);
        }
        
        let payrollData: any[] = [];
        
        // Handle the actual response format
        if (response && typeof response === 'object') {
          if (response.empId) {
            payrollData = [response];
          } else if (response.data && Array.isArray(response.data)) {
            payrollData = response.data;
          } else if (response.payrolls && Array.isArray(response.payrolls)) {
            payrollData = response.payrolls;
          } else if (Array.isArray(response)) {
            payrollData = response;
          } else {
            console.warn('Unexpected payroll response format:', response);
          }
        }
        
        // Enhance payroll data with department and branch information
        this.payrolls = payrollData.map(payroll => {
          const deptId = payroll.deptId || this.employeeDeptMap.get(payroll.empId) || '';
          const branchId = payroll.branchId || this.employeeBranchMap.get(payroll.empId) || '';
          const deptName = this.getDepartmentName(deptId);
          
          return {
            ...payroll,
            deptId,
            branchId,
            deptName
          };
        });
        
        this.applyFilters();
        this.loading = false;
        
        // IMPORTANT: Emit initial filter state after data is loaded
        this.updateFilterService();
        
        // For debugging
        if (this.debugMode) {
          console.log('Emitting initial filter state:', {
            branchId: this.selectedBranchId,
            departmentId: this.selectedDepartmentId,
            year: this.selectedYear,
            month: this.selectedMonth,
            searchTerm: this.searchTerm,
            payrollsCount: this.payrolls.length,
            filteredPayrollsCount: this.filteredPayrolls.length
          });
        }
      },
      error: (error: HttpErrorResponse) => {
        console.error('Error fetching payroll data:', error);
        this.error = error.message || 'Failed to load payroll data.';
        this.loading = false;
      }
    });
}
  // Apply filters to payroll data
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
      payroll.lastName.toLowerCase().includes(term) ||
      (payroll.deptName && payroll.deptName.toLowerCase().includes(term))
    );
  }
  
  this.filteredPayrolls = filtered;
  this.syncRowData();
  
  // Always update filter service when filters change
  this.updateFilterService();
}

// 5. Add a flag to track if initial data has been loaded
private initialDataLoaded = false;

  // Get department name by ID
  getDepartmentName(deptId: string): string {
    if (!deptId) return 'Unknown Department';
    
    // Try different possible field names for department ID
    const department = this.allDepartments.find(dept => 
      dept.dept_id === deptId || dept.id === deptId || dept.deptId === deptId
    );
    
    // Try different possible field names for department name
    return department ? (department.dept_name || department.name || 'Unknown Department') : 'Unknown Department';
  }

  // Set active tab based on current route
  private setActiveTabFromRoute(): void {
    // Get the current route
    let route = this.router.url;
    
    // Remove query parameters if any
    route = route.split('?')[0];
    
    // Remove trailing slash if present
    if (route.endsWith('/')) {
      route = route.slice(0, -1);
    }
    
    // Get all segments of the URL
    const segments = route.split('/');
    
    // The last segment is our route identifier
    const lastSegment = segments[segments.length - 1];
    
    // Map URL segments to tab names
    const routeToTabMap: {[key: string]: string} = {
      'loan':'loan',
      'payment-letter': 'pay-letter',
      'gis': 'gis',
      'department-pf': 'department-pf',
      'payroll': 'master',
      'pay-roll': 'master',
      '': 'master' // root route
    };
    
    // Set the active tab based on the URL segment
    this.activeTab = routeToTabMap[lastSegment] || 'master';
  }

  // Navigate to different tabs
  navigateTo(tab: string): void {
    const routes: {[key: string]: string} = {
      'pay-letter': 'payment-letter',
      'gis': 'gis',
      'department-pf': 'department-pf',
      'master': 'payroll',
      'loan' : 'loan'
    };
    
    if (routes[tab]) {
      // For master tab, we're already at the base route
      if (tab === 'master') {
        this.router.navigate(['pay-roll']);
      } else {
        this.router.navigate(['pay-roll', routes[tab]]);
      }
      this.activeTab = tab;
    }
  }

  // Reset all filters
  resetFilters(): void {
    this.selectedBranchId = '';
    this.selectedDepartmentId = '';
    this.searchTerm = '';
    if (this.searchInput) {
      this.searchInput.nativeElement.value = '';
    }
    this.updateDepartmentFilter();
    this.applyFilters();
  }

  // Calculation methods
  calculateActualPay(payroll: PayrollData): number {
    return payroll.basic + payroll.allowance;
  }

  calculateTaxableIncome(payroll: PayrollData): number {
    return payroll.grossSalary - payroll.gpf - payroll.gis;
  }

  calculateNetIncome(payroll: PayrollData): number {
   return payroll.actualPay+payroll.allowance - payroll.gpf - payroll.gis;
  }

  getOfficeAdvance(payroll: PayrollData): number {
    return payroll.officeAdvance || 0;
  }

  getBankLoan(payroll: PayrollData): number {
    return payroll.loan || 0;
  }

  getRecovery(payroll: PayrollData): number {
    return payroll.recovery;
  }
  private getTotalAmount(): number {
  return this.filteredPayrolls.reduce((total, payroll) => total + (payroll.netSalary || 0), 0);
}

  // Payroll generation
  generatePayroll() {
  if (!confirm('Are you sure you want to generate payroll for the selected period?')) {
    return;
  }

  this.isGeneratingPayroll = true;
  
 const payload = {
year: this.selectedYear,
      month: this.selectedMonth,
  revenueRtNumber: this.revenueRtNumber
};
    // Show the popup instead of immediately generating
    this.showRevenueRtPopup = true;
    this.revenueRtNumber = '';
  }
submitRevenueRtNumber() {
  if (!this.revenueRtNumber || this.revenueRtNumber.trim().length === 0) {
    alert('Please enter a valid Revenue RT Number');
    return;
  }

  this.isSubmitting = true;
  
  // The backend expects revenueRtNumber as a query parameter, not in the request body
  const params = new HttpParams().set('revenueRtNumber', this.revenueRtNumber.trim());

  console.log('Sending revenueRtNumber as query parameter:', this.revenueRtNumber.trim());

  // Send POST request with empty body and revenueRtNumber as query parameter
  this.http.post(`${environment.payrollApiUrl}/api/payRoll/issueSalary`, null, {
    params: params,
    headers: new HttpHeaders({ 'Content-Type': 'application/json' }),
    responseType: 'text' // Since backend returns ResponseEntity<String>
  })
  .pipe(
    catchError((error: HttpErrorResponse) => {
      this.isSubmitting = false;
      console.error('HTTP Error Details:', error);
      
      if (error.status === 400) {
        console.error('400 Bad Request - Full error:', error.error);
        
        // Try to parse the error response for more details
        if (error.error && typeof error.error === 'object') {
          alert(`Invalid request: ${error.error.error || 'Please check your input'}`);
        } else {
          alert('Invalid request format. Please check the Revenue RT Number.');
        }
      } else {
        alert('Failed to generate payroll. Please try again.');
      }
      
      return throwError(() => error);
    })
  )
  .subscribe({
    next: (response: string) => {
      this.isSubmitting = false;
      this.showRevenueRtPopup = false;
      console.log('Payroll generation successful:', response);
      
      // Since backend returns ResponseEntity<String>, we get the string directly
      alert(response || 'Payroll generated successfully!');
      
      this.fetchPayrollData();
    },
    error: (error) => {
      this.isSubmitting = false;
      // Error already handled in catchError
    }
  });
}

  // Method to cancel the popup
  cancelRevenueRtPopup() {
    this.showRevenueRtPopup = false;
    this.revenueRtNumber = '';
  }

  // Export salary details with department grouping
  async exportPayrollWithFormat(): Promise<void> {
    try {
      // Group payrolls by department
      const payrollsByDepartment = this.groupPayrollsByDepartment();
      
      // Create workbook and add department sheets
      const wb = XLSX.utils.book_new();
      
      // Create main payroll summary sheet
      this.createPayrollSummarySheet(wb, payrollsByDepartment);
      
      // Generate the Excel file
      const fileName = `Payroll_${this.getMonthName(this.selectedMonth)}_${this.selectedYear}.xlsx`;
      XLSX.writeFile(wb, fileName);
      
    } catch (error) {
      console.error('Error exporting payroll:', error);
      alert('Error exporting payroll. Please try again.');
    }
  }

  // Helper method to group payrolls by department
  private groupPayrollsByDepartment(): {[key: string]: PayrollData[]} {
  const grouped: {[key: string]: PayrollData[]} = {};
  
  this.filteredPayrolls.forEach(payroll => {
    const deptName = payroll.deptName || 'Unknown Department';
    
    if (!grouped[deptName]) {
      grouped[deptName] = [];
    }
    
    grouped[deptName].push(payroll);
  });
  
  // Sort employees within each department alphabetically by name
  for (const deptName in grouped) {
    grouped[deptName].sort((a, b) => {
      const nameA = `${a.firstName} ${a.lastName}`.toLowerCase();
      const nameB = `${b.firstName} ${b.lastName}`.toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }
  
  return grouped;
}

  // Helper method to create the formatted payroll sheet
private applyBhutaneseCurrencyFormatting(worksheet: any, currencyColumns: number[], rowCount: number): void {
  // Define the Bhutanese currency format
  const bhutaneseFormat = '#,##0.00';
  
  // Apply formatting to specified columns
  currencyColumns.forEach(colIndex => {
    const colLetter = XLSX.utils.encode_col(colIndex);
    
    // Apply formatting to all data rows (skip headers which are usually in rows 1-4)
    for (let row = 5; row <= rowCount + 4; row++) {
      const cellAddress = `${colLetter}${row}`;
      
      if (worksheet[cellAddress]) {
        // Add custom number format
        worksheet[cellAddress].z = bhutaneseFormat;
      }
    }
  });
}
private applyCellStyle(value: any, options: any = {}): any {
  // Format numbers with comma separators
  let formattedValue = value;
  if (typeof value === 'number') {
    formattedValue = value.toLocaleString('en-IN');
  }
  
  return {
    v: value, // Keep original value for calculations
    t: typeof value === 'number' ? 'n' : 's', // Set cell type
    s: {
      fill: { fgColor: { rgb: "FFFFFF" } },
      font: { 
        bold: options.bold || false,
        color: { rgb: options.color || "000000" }
      },
      border: options.border
        ? {
            top: { style: "thin", color: { rgb: "000000" } },
            bottom: { style: "thin", color: { rgb: "000000" } },
            left: { style: "thin", color: { rgb: "000000" } },
            right: { style: "thin", color: { rgb: "000000" } },
          }
        : undefined,
      alignment: { 
        horizontal: options.align || "center", 
        vertical: "center",
        wrapText: options.wrapText !== undefined ? options.wrapText : true
      },
      numFmt: typeof value === 'number' ? '#,##0' : undefined // Add number formatting
    }
  };
}

// Update the createPayrollSummarySheet method
private createPayrollSummarySheet(wb: any, payrollsByDepartment: { [key: string]: PayrollData[] }): void {
  const data: any[][] = [];

  // Row 1: Organisation (merged across columns A–P)
  data.push([
    this.applyCellStyle("Organisation : NGN Technologies Private Limited", { bold: true, align: "left", wrapText: false }),
    ...Array(15).fill(this.applyCellStyle("", {border: false}))
  ]);

  // Row 2: TPN (merged across columns A–P)
  data.push([
    this.applyCellStyle(`TPN No. : NAC00041`, { bold: true, align: "left", wrapText: false }),
    ...Array(15).fill(this.applyCellStyle("", {border: false}))
  ]);

  // Row 3: Month (merged across columns A–P)
  data.push([
    this.applyCellStyle(`Salary for the month of ${this.getMonthName(this.selectedMonth)} ${this.selectedYear}`, { bold: true, align: "left", wrapText: false }),
    ...Array(15).fill(this.applyCellStyle("", {border: false}))
  ]);

  // Empty row
  data.push(Array(16).fill(this.applyCellStyle("", {border: false})));
  
  // Define the specific department sequence
  const departmentSequence = [
    'Administration & Management',
    'Finance Division',
    'Xerox Division',
    'Diebold',
    'TSSD',
    'Sales & Marketing Division',
    'Retail Shop',
    'NGN, Phuentsholing',
    'NGN, Gelephu',
    'E_centric'
  ];
  
  // Get all department names from the data
  const allDepartmentNames = Object.keys(payrollsByDepartment);
  
  // Create the ordered department list
  const orderedDepartments: string[] = [];
  
  // First add departments in the specified sequence
  departmentSequence.forEach(deptName => {
    const foundDept = allDepartmentNames.find(
      actualDept => actualDept.toLowerCase().includes(deptName.toLowerCase())
    );
    
    if (foundDept) {
      orderedDepartments.push(foundDept);
    }
  });
  
  // Then add any remaining departments
  allDepartmentNames.forEach(deptName => {
    if (!orderedDepartments.includes(deptName)) {
      orderedDepartments.push(deptName);
    }
  });
  
  // Track total rows for formatting
  let totalDataRows = 0;
  
  // Initialize grand totals
  let grandBasicPayTotal = 0;
  let grandActualPayTotal = 0;
  let grandAllowanceTotal = 0;
  let grandTotalIncomeTotal = 0;
  let grandPFundTotal = 0;
  let grandGISTotal = 0;
  let grandTaxableIncomeTotal = 0;
  let grandNetIncomeTotal = 0;
  let grandSalaryTaxTotal = 0;
  let grandHealthTaxTotal = 0;
  let grandOfficeAdvanceTotal = 0;
  let grandBankLoanTotal = 0;
  let grandRecoveryTotal = 0;
  let grandNetPayTotal = 0;
  
  // Process each department in the ordered sequence
  orderedDepartments.forEach(deptName => {
    const departmentPayrolls = payrollsByDepartment[deptName];
    if (!departmentPayrolls) return;
    
    // Sort employees by empCode within the department
    const sortedPayrolls = [...departmentPayrolls].sort((a, b) => {
      // Convert to string and compare
      return a.empCode.toString().localeCompare(b.empCode.toString());
    });
    
    // Add department header with bold formatting - merged across all columns
    data.push([
      this.applyCellStyle(deptName, { bold: true, align: "left", border: false, wrapText: false }),
      ...Array(15).fill(this.applyCellStyle("", {border: false}))
    ]);
    totalDataRows++; // Department header row

    
    // Add column headers with bold formatting
    data.push([
      this.applyCellStyle("Employee ID", { bold: true, border: true }),
      this.applyCellStyle("Name", { bold: true, border: true }),
      this.applyCellStyle("Basic Pay", { bold: true, border: true }),
      this.applyCellStyle("Actual Pay", { bold: true, border: true }),
      this.applyCellStyle("Allowance", { bold: true, border: true }),
      this.applyCellStyle("Total Income", { bold: true, border: true }),
      this.applyCellStyle("P.Fund", { bold: true, border: true }),
      this.applyCellStyle("GIS", { bold: true, border: true }),
      this.applyCellStyle("Income for Taxation", { bold: true, border: true }),
      this.applyCellStyle("Net Income", { bold: true, border: true }),
      this.applyCellStyle("Salary Tax", { bold: true, border: true }),
      this.applyCellStyle("Health Tax", { bold: true, border: true }),
      this.applyCellStyle("Office Advance", { bold: true, border: true }),
      this.applyCellStyle("Bank Loan", { bold: true, border: true }),
      this.applyCellStyle("Recovery", { bold: true, border: true }),
      this.applyCellStyle("Net Pay", { bold: true, border: true })
    ]);
    totalDataRows++;
    
    // Add employee rows for this department
    let deptBasicPayTotal = 0;
    let deptActualPayTotal = 0;
    let deptAllowanceTotal = 0;
    let deptTotalIncomeTotal = 0;
    let deptPFundTotal = 0;
    let deptGISTotal = 0;
    let deptTaxableIncomeTotal = 0;
    let deptNetIncomeTotal = 0;
    let deptSalaryTaxTotal = 0;
    let deptHealthTaxTotal = 0;
    let deptOfficeAdvanceTotal = 0;
    let deptBankLoanTotal = 0;
    let deptRecoveryTotal = 0;
    let deptNetPayTotal = 0;
    
    // Use the sorted payrolls instead of the original array
    sortedPayrolls.forEach(payroll => {
      const taxableIncome = this.calculateTaxableIncome(payroll);
      const netIncome = this.calculateNetIncome(payroll);
      const officeAdvance = this.getOfficeAdvance(payroll);
      const bankLoan = this.getBankLoan(payroll);
      const recovery = this.getRecovery(payroll);
      
      // Accumulate department totals (using raw numbers)
      deptBasicPayTotal += payroll.basic;
      deptActualPayTotal += payroll.actualPay;
      deptAllowanceTotal += payroll.allowance;
      deptTotalIncomeTotal += payroll.grossSalary;
      deptPFundTotal += payroll.gpf;
      deptGISTotal += payroll.gis;
      deptTaxableIncomeTotal += taxableIncome;
      deptNetIncomeTotal += netIncome;
      deptSalaryTaxTotal += payroll.tds;
      deptHealthTaxTotal += payroll.healthTax;
      deptOfficeAdvanceTotal += officeAdvance;
      deptBankLoanTotal += bankLoan;
      deptRecoveryTotal += recovery;
      deptNetPayTotal += payroll.netSalary;
      
      // Use formatted numbers with comma separators
      data.push([
        this.applyCellStyle(payroll.empCode, { border: true }),
        this.applyCellStyle(`${payroll.firstName} ${payroll.middleName} ${payroll.lastName}`, { border: true }),
        this.applyCellStyle(payroll.basic, { border: true }),
        this.applyCellStyle(payroll.actualPay, { border: true }),
        this.applyCellStyle(payroll.allowance, { border: true }),
        this.applyCellStyle(payroll.grossSalary, { border: true }),
        this.applyCellStyle(payroll.gpf, { border: true }),
        this.applyCellStyle(payroll.gis, { border: true }),
        this.applyCellStyle(taxableIncome, { border: true }),
        this.applyCellStyle(netIncome, { border: true }),
        this.applyCellStyle(payroll.tds, { border: true }),
        this.applyCellStyle(payroll.healthTax, { border: true }),
        this.applyCellStyle(officeAdvance, { border: true }),
        this.applyCellStyle(bankLoan, { border: true }),
        this.applyCellStyle(recovery, { border: true }),
        this.applyCellStyle(payroll.netSalary, { border: true }),
      ]);
      totalDataRows++;
    });
    
    // Add department totals row (use raw numbers for calculations but formatted display)
    data.push([
      this.applyCellStyle("TOTAL", { bold: true, border: true }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle(deptBasicPayTotal, { bold: true, border: true }),
      this.applyCellStyle(deptActualPayTotal, { bold: true, border: true }),
      this.applyCellStyle(deptAllowanceTotal, { bold: true, border: true }),
      this.applyCellStyle(deptTotalIncomeTotal, { bold: true, border: true }),
      this.applyCellStyle(deptPFundTotal, { bold: true, border: true }),
      this.applyCellStyle(deptGISTotal, { bold: true, border: true }),
      this.applyCellStyle(deptTaxableIncomeTotal, { bold: true, border: true }),
      this.applyCellStyle(deptNetIncomeTotal, { bold: true, border: true }),
      this.applyCellStyle(deptSalaryTaxTotal, { bold: true, border: true }),
      this.applyCellStyle(deptHealthTaxTotal, { bold: true, border: true }),
      this.applyCellStyle(deptOfficeAdvanceTotal, { bold: true, border: true }),
      this.applyCellStyle(deptBankLoanTotal, { bold: true, border: true }),
      this.applyCellStyle(deptRecoveryTotal, { bold: true, border: true }),
      this.applyCellStyle(deptNetPayTotal, { bold: true, border: true })
    ]);
    totalDataRows++; // Total row
    
    // Add department totals to grand totals
    grandBasicPayTotal += deptBasicPayTotal;
    grandActualPayTotal += deptActualPayTotal;
    grandAllowanceTotal += deptAllowanceTotal;
    grandTotalIncomeTotal += deptTotalIncomeTotal;
    grandPFundTotal += deptPFundTotal;
    grandGISTotal += deptGISTotal;
    grandTaxableIncomeTotal += deptTaxableIncomeTotal;
    grandNetIncomeTotal += deptNetIncomeTotal;
    grandSalaryTaxTotal += deptSalaryTaxTotal;
    grandHealthTaxTotal += deptHealthTaxTotal;
    grandOfficeAdvanceTotal += deptOfficeAdvanceTotal;
    grandBankLoanTotal += deptBankLoanTotal;
    grandRecoveryTotal += deptRecoveryTotal;
    grandNetPayTotal += deptNetPayTotal;
    
    // Add empty row between departments
    data.push(Array(16).fill(this.applyCellStyle("", {border: false})));
    totalDataRows++; // Empty row
  });
  
  // Add GRAND TOTAL section
  data.push(Array(16).fill(this.applyCellStyle("", {border: false}))); // Extra empty row before grand total
  totalDataRows++;
  
  // Add grand total header row with styling
  data.push([
    this.applyCellStyle("GRAND TOTAL", { bold: true, border: true }),
    this.applyCellStyle("", { border: true }),
    this.applyCellStyle(grandBasicPayTotal, { bold: true, border: true }),
    this.applyCellStyle(grandActualPayTotal, { bold: true, border: true }),
    this.applyCellStyle(grandAllowanceTotal, { bold: true, border: true }),
    this.applyCellStyle(grandTotalIncomeTotal, { bold: true, border: true }),
    this.applyCellStyle(grandPFundTotal, { bold: true, border: true }),
    this.applyCellStyle(grandGISTotal, { bold: true, border: true }),
    this.applyCellStyle(grandTaxableIncomeTotal, { bold: true, border: true }),
    this.applyCellStyle(grandNetIncomeTotal, { bold: true, border: true }),
    this.applyCellStyle(grandSalaryTaxTotal, { bold: true, border: true }),
    this.applyCellStyle(grandHealthTaxTotal, { bold: true, border: true }),
    this.applyCellStyle(grandOfficeAdvanceTotal, { bold: true, border: true }),
    this.applyCellStyle(grandBankLoanTotal, { bold: true, border: true }),
    this.applyCellStyle(grandRecoveryTotal, { bold: true, border: true }),
    this.applyCellStyle(grandNetPayTotal, { bold: true, border: true })
  ]);

  // Create worksheet
  const ws = XLSX.utils.aoa_to_sheet(data);
  
  // Disable gridlines for the entire worksheet
  (ws as any)['!gridlines'] = false;
  
  // Set up merges for header rows
  const merges = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 15 } }, // Organisation row
    { s: { r: 1, c: 0 }, e: { r: 1, c: 15 } }, // TPN row
    { s: { r: 2, c: 0 }, e: { r: 2, c: 15 } }, // Month row
  ];
  
  // Add merges for department headers
  let currentRow = 4; // Start after the initial headers and empty row
  orderedDepartments.forEach(deptName => {
    const departmentPayrolls = payrollsByDepartment[deptName];
    if (!departmentPayrolls) return;
    
    // Add merge for this department header
    merges.push({ s: { r: currentRow, c: 0 }, e: { r: currentRow, c: 15 } });
    
    // Move to next department (header row + column headers + data rows + total row + empty row)
    currentRow += 3 + departmentPayrolls.length + 2;
  });
  
  ws['!merges'] = merges;
  
  // Set column widths
  ws['!cols'] = [
    { wch: 15 }, { wch: 25 }, { wch: 12 }, { wch: 12 },
    { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 8 },
    { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 12 },
    { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 12 }
  ];

  // Append sheet
  XLSX.utils.book_append_sheet(wb, ws, "Salary Summary");
}

  // Helper method to get month name
  private getMonthName(monthValue: string): string {
    const month = this.months.find(m => m.value === monthValue);
    return month ? month.name : 'Unknown Month';
  }

  exportPayroll() {
    const monthParam = parseInt(this.selectedMonth, 10).toString();
    const params = new HttpParams()
      .set('year', this.selectedYear)
      .set('month', monthParam);

    this.http.get(`${environment.payrollApiUrl}/api/payRoll/exportPayroll`, {
      params,
      responseType: 'blob'
    }).subscribe({
      next: (blob: Blob) => {
        const monthName = this.months.find(m => m.value === this.selectedMonth)?.name || 'Month';
        const fileName = `Salary_Details_${monthName}_${this.selectedYear}.xlsx`;
        
        saveAs(blob, fileName);
      },
      error: (err) => {
        console.error('Error exporting payroll:', err);
        alert('Failed to export payroll data. Please try again.');
      }
    });
  }
  
async exportAllToExcel() {
  try {
    this.loading = true;
    const wb = XLSX.utils.book_new();
    
    // Group payrolls by department first
    const payrollsByDepartment = this.groupPayrollsByDepartment();
    console.log('Departments with payroll data:', Object.keys(payrollsByDepartment));
    
    // Create all sheets sequentially
    await this.createPayrollSummarySheet(wb, payrollsByDepartment);
    await this.createPaymentLetterSheet(wb, payrollsByDepartment);
    await this.createDepartmentPFSheet(wb, payrollsByDepartment);
    await this.createGISSheet(wb, payrollsByDepartment);
    await this.createLoanRepaySheet(wb, payrollsByDepartment)
    
    // Generate the Excel file
    const monthName = this.getMonthName(this.selectedMonth);
    XLSX.writeFile(wb, `Payroll_Export_${monthName}_${this.selectedYear}.xlsx`);
    this.loading = false;
    
  } catch (error) {
    console.error('Error exporting all data:', error);
    this.loading = false;
    alert('Error exporting all data. Please try again.');
  }
}
private async createPaymentLetterSheet(
  wb: any,
  payrollsByDepartment: { [key: string]: PayrollData[] }
): Promise<void> {
  try {
    const data: any[][] = [];

    
    data.push([
      this.applyCellStyle("", { bold: true, align: "left" }),
      ...Array(3).fill("")
    ]);

  
    data.push([
      this.applyCellStyle("", { bold: true, align: "left" }),
      ...Array(3).fill("")
    ]);

    
    data.push([
      this.applyCellStyle("", { bold: true, align: "left" }),
      ...Array(3).fill("")
    ]);

    // Empty row
    data.push(Array(4).fill(""));

    // Ref No. and Date
    data.push([
      this.applyCellStyle(
        `NGN/Acct-Salary-${this.getMonthName(this.selectedMonth)}-${this.selectedYear}/008`,
        { align: "left" }
      ),
      "",
      "",
      this.applyCellStyle(new Date().toLocaleDateString("en-GB"), {
        align: "right"
      })
    ]);

    // Letter Body
    data.push([this.applyCellStyle("To,", { align: "left", bold: true }), ...Array(3).fill("")]);
    data.push([this.applyCellStyle("The Vice President", { align: "left", bold: true }), ...Array(3).fill("")]);
    data.push([this.applyCellStyle("Druk PNB Bank Ltd.", { align: "left", bold: true }), ...Array(3).fill("")]);
    data.push([this.applyCellStyle("Thimphu", { align: "left", bold: true }), ...Array(3).fill("")]);

    // Empty row
    data.push(Array(4).fill(""));

    // Subject line
    data.push([
      this.applyCellStyle(
        `Sub:   Salary for the month of ${this.getMonthName(this.selectedMonth)} ${this.selectedYear}`,
        { bold: true, underline: true, align: "left", fontSize: 14 }
      ),
      ...Array(3).fill("")
    ]);

    // Empty row
    data.push(Array(4).fill(""));

    // Sir
    data.push([this.applyCellStyle("Sir,", { align: "left" }), ...Array(3).fill("")]);

    // Cheque + Amount line
    data.push([
      this.applyCellStyle(
        `Please find cheque No. ................... dt. ...................... amounting to Nu. `,
        { align: "left", wrapText: true }
      ),
      ...Array(3).fill("")
    ]);

    // Cheque details line 2
    data.push([
      this.applyCellStyle(
        `${this.getTotalAmount().toFixed(2)}, Please credit our below staff account with respective amount.`,
        { align: "left", wrapText: true }
      ),
      ...Array(3).fill("")
    ]);

    // Department order
    const departmentSequence = [
      "Administration & Management",
      "Finance Division",
      "Xerox Division",
      "Diebold",
      "TSSD",
      "Sales & Marketing Division",
      "Retail Shop",
      "NGN, Phuentsholing",
      "NGN, Gelephu",
      "E_centric"
    ];

    // Keep track of merges
    const merges: any[] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } },
      { s: { r: 4, c: 0 }, e: { r: 4, c: 2 } },
      { s: { r: 5, c: 0 }, e: { r: 5, c: 3 } },
      { s: { r: 6, c: 0 }, e: { r: 6, c: 3 } },
      { s: { r: 7, c: 0 }, e: { r: 7, c: 3 } },
      { s: { r: 8, c: 0 }, e: { r: 8, c: 3 } },
      { s: { r: 10, c: 0 }, e: { r: 10, c: 3 } },
      { s: { r: 12, c: 0 }, e: { r: 12, c: 3 } },
      { s: { r: 13, c: 0 }, e: { r: 13, c: 3 } },
      { s: { r: 14, c: 0 }, e: { r: 14, c: 3 } }
    ];

    let grandTotal = 0;

    // Build department sections
    for (const deptName of departmentSequence) {
      let departmentPayrolls = payrollsByDepartment[deptName] || [];

      if (departmentPayrolls.length > 0) {
        const deptRowIndex = data.length;

        // Add Department Header Row
        data.push([
          this.applyCellStyle(deptName, { bold: true, border: true, align: "left" }),
          ...Array(3).fill("")
        ]);

        // Merge department heading
        merges.push({ s: { r: deptRowIndex, c: 0 }, e: { r: deptRowIndex, c: 3 } });

        // Table Header
        data.push([
          this.applyCellStyle("Employee ID", { bold: true, border: true }),
          this.applyCellStyle("Name", { bold: true, border: true }),
          this.applyCellStyle("Account Number", { bold: true, border: true }),
          this.applyCellStyle("Amount", { bold: true, border: true, align: "right" })
        ]);

        // 🔹 Sort employees by empCode ascending before looping
        departmentPayrolls = departmentPayrolls.sort((a, b) =>
          (a.empCode || "").localeCompare(b.empCode || "", undefined, { numeric: true })
        );

        let deptTotal = 0;

        // Employees
        for (const payroll of departmentPayrolls) {
          let accountNumber = "N/A";
          try {
            const employeeData = await this.http
              .get<any>(`${environment.apiUrl}/api/v1/employees/${payroll.empId}`)
              .toPromise();

            if (employeeData?.bankDetails?.length > 0) {
              const primaryAccount =
                employeeData.bankDetails.find((d: any) => d.isPrimaryAccount) ||
                employeeData.bankDetails[0];
              accountNumber = primaryAccount.accountNumber || "N/A";
            }
          } catch (err) {
            console.error(`Error fetching bank details for ${payroll.empId}:`, err);
          }

          data.push([
            this.applyCellStyle(payroll.empCode, { border: true }),
            this.applyCellStyle(
              `${payroll.firstName} ${payroll.middleName || ""} ${payroll.lastName}`
                .trim()
                .replace(/\s+/g, " "),
              { border: true }
            ),
            this.applyCellStyle(accountNumber, { border: true }),
            this.applyCellStyle((payroll.netSalary || 0).toFixed(2), {
              border: true,
              align: "right"
            })
          ]);

          deptTotal += payroll.netSalary || 0;
        }

        // 🔹 Department Total row
        data.push([
          this.applyCellStyle("Total", { bold: true, border: true, align: "right" }),
          this.applyCellStyle("", { border: true }),
          this.applyCellStyle("", { border: true }),
          this.applyCellStyle(deptTotal, { bold: true, border: true, align: "right" })
        ]);

        // Add to grand total
        grandTotal += deptTotal;

        // Empty row after department
        data.push(Array(4).fill(""));
      }
    }

    // 🔹 Grand Total
    data.push([
      this.applyCellStyle("Grand Total", { bold: true, border: true, align: "right" }),
      "",
      "",
      this.applyCellStyle(grandTotal.toFixed(2), { bold: true, border: true, align: "right" })
    ]);

    // Amount in words
    const amountWordsRowIndex = data.length;

    data.push([
  this.applyCellStyle(
    `(${this.numberToWords(grandTotal)} only.)`,
    { italic: true, align: "left", wrapText: true,bold: true }
  ),
  ...Array(3).fill("")
]);

// Merge across all 4 columns (A:D)
merges.push({
  s: { r: amountWordsRowIndex, c: 0 },
  e: { r: amountWordsRowIndex, c: 3 }
});
    // Empty row
    data.push(Array(4).fill(""));

    // Signature block
    data.push([
      "",
      "",
      this.applyCellStyle("Yamuna Rai", { bold: true, align: "center" }),
      ""
    ]);
    data.push([
      "",
      "",
      this.applyCellStyle("Director", { bold: true, align: "center" }),
      ""
    ]);

    // Create worksheet
    const ws = XLSX.utils.aoa_to_sheet(data);

    // Apply merges
    ws["!merges"] = merges;

    // Column widths
    ws["!cols"] = [
      { wch: 15 },
      { wch: 30 },
      { wch: 25 },
      { wch: 15 }
    ];

    XLSX.utils.book_append_sheet(wb, ws, "Payment Letter");
  } catch (error) {
    console.error("Error in createPaymentLetterSheet:", error);
    throw error;
  }
}

// Helper to convert number into words
private numberToWords(amount: number): string {
  const toWords = require("number-to-words").toWords;
  return "Ngultrum " + toWords(amount).replace(/,/g, "") + " ";
}

private async createDepartmentPFSheet(wb: any, payrollsByDepartment: {[key: string]: PayrollData[]}): Promise<void> {
  try {
    const data: any[][] = [];

    // Header rows (merged across all columns)
    data.push([
      this.applyCellStyle("Organisation : NGN Technologies Private Limited", { bold: true, align: "left", wrapText: false }),
      ...Array(7).fill(this.applyCellStyle("", {border: false}))
    ]);

    data.push([
      this.applyCellStyle("TPN No. : NAC00041", { bold: true, align: "left", wrapText: false }),
      ...Array(7).fill(this.applyCellStyle("", {border: false}))
    ]);

    data.push([
      this.applyCellStyle(`PF Contribution for the month of ${this.getMonthName(this.selectedMonth)} ${this.selectedYear}`, 
        { bold: true, align: "center", wrapText: false }),
      ...Array(7).fill(this.applyCellStyle("", {border: false}))
    ]);

    // Empty row
    data.push(Array(8).fill(this.applyCellStyle("", {border: false})));

    // Column headers
   

    let currentRow = data.length;
    let grandTotalBasic = 0;
    let grandTotalEmployerPF = 0;
    let grandTotalEmployeePF = 0;
    let grandTotal = 0;

    // Define the specific department sequence
    const departmentSequence = [
      'Administration & Management',
      'Finance Division',
      'Xerox Division',
      'Diebold',
      'TSSD',
      'Sales & Marketing Division',
      'Retail Shop',
      'NGN, Phuentsholing',
      'NGN, Gelephu',
      'E_centric'
    ];

    // Get all department names from the data
    const allDepartmentNames = Object.keys(payrollsByDepartment);
    
    // Create the ordered department list
    const orderedDepartments: string[] = [];
    
    departmentSequence.forEach(deptName => {
      const foundDept = allDepartmentNames.find(
        actualDept => actualDept.toLowerCase().includes(deptName.toLowerCase())
      );
      if (foundDept) orderedDepartments.push(foundDept);
    });
    
    allDepartmentNames.forEach(deptName => {
      if (!orderedDepartments.includes(deptName)) orderedDepartments.push(deptName);
    });

    // Track merges for department headers
    const merges: any[] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 7 } }
    ];

    // Process each department
    for (const deptName of orderedDepartments) {
      const departmentPayrolls = payrollsByDepartment[deptName];
      if (!departmentPayrolls || departmentPayrolls.length === 0) continue;

      // Add department header
      const deptRowIndex = data.length;
      data.push([
        this.applyCellStyle(deptName, { bold: true, align: "left", border: false }),
        ...Array(7).fill(this.applyCellStyle("", {border: false}))
      ]);
       data.push([
      this.applyCellStyle("Emp Code", { bold: true, border: true }),
      this.applyCellStyle("Name", { bold: true, border: true }),
      this.applyCellStyle("CID No", { bold: true, border: true }),
      this.applyCellStyle("PPF No", { bold: true, border: true }),
      this.applyCellStyle("Basic Pay", { bold: true, border: true }),
      this.applyCellStyle("Employer PF", { bold: true, border: true }),
      this.applyCellStyle("Employee PF", { bold: true, border: true }),
      this.applyCellStyle("Total", { bold: true, border: true })
    ]);
      // Add merge for department header
      merges.push({ s: { r: deptRowIndex, c: 0 }, e: { r: deptRowIndex, c: 7 } });
      currentRow++;

      let deptTotalBasic = 0;
      let deptTotalEmployerPF = 0;
      let deptTotalEmployeePF = 0;
      let deptTotal = 0;

      // Sort employees by empCode
      const sortedPayrolls = [...departmentPayrolls].sort((a, b) => {
        return a.empCode.toString().localeCompare(b.empCode.toString());
      });

      // Process each employee in the department
      for (const payroll of sortedPayrolls) {
        try {
          const employeeData = await this.http.get<any>(
            `${environment.apiUrl}/api/v1/employees/${payroll.empId}`
          ).toPromise();
          
          let cidNo = 'N/A';
          if (employeeData && employeeData.employee) {
            cidNo = employeeData.employee.cidNumber || 'N/A';
          }
          
          const employerContribution = payroll.gpf || 0;
          const employeeContribution = payroll.gpf || 0;
          const total = employerContribution + employeeContribution;
          
          // Add employee data
          data.push([
            this.applyCellStyle(payroll.empCode, { border: true }),
            this.applyCellStyle(
              `${payroll.firstName} ${payroll.middleName || ''} ${payroll.lastName}`.trim().replace(/\s+/g, ' '),
              { border: true }
            ),
            this.applyCellStyle(cidNo, { border: true }),
            this.applyCellStyle('', { border: true }), // PPF No
            this.applyCellStyle(payroll.basic || 0, { border: true }),
            this.applyCellStyle(employerContribution, { border: true }),
            this.applyCellStyle(employeeContribution, { border: true }),
            this.applyCellStyle(total, { border: true })
          ]);
          
          deptTotalBasic += payroll.basic || 0;
          deptTotalEmployerPF += employerContribution;
          deptTotalEmployeePF += employeeContribution;
          deptTotal += total;
          
          currentRow++;
        } catch (err) {
          console.error(`Error fetching employee data for ${payroll.empId}:`, err);
          const employerContribution = payroll.gpf || 0;
          const employeeContribution = payroll.gpf || 0;
          const total = employerContribution + employeeContribution;
          
          data.push([
            this.applyCellStyle(payroll.empCode, { border: true }),
            this.applyCellStyle(
              `${payroll.firstName} ${payroll.lastName}`.trim(),
              { border: true }
            ),
            this.applyCellStyle('N/A', { border: true }),
            this.applyCellStyle('', { border: true }), // PPF No
            this.applyCellStyle(payroll.basic || 0, { border: true }),
            this.applyCellStyle(employerContribution, { border: true }),
            this.applyCellStyle(employeeContribution, { border: true }),
            this.applyCellStyle(total, { border: true })
          ]);
          
          deptTotalBasic += payroll.basic || 0;
          deptTotalEmployerPF += employerContribution;
          deptTotalEmployeePF += employeeContribution;
          deptTotal += total;
          
          currentRow++;
        }
      }

      // Add department totals row
      data.push([
        this.applyCellStyle("Total", { bold: true, border: true, align: "right" }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle(deptTotalBasic, { bold: true, border: true }),
        this.applyCellStyle(deptTotalEmployerPF, { bold: true, border: true }),
        this.applyCellStyle(deptTotalEmployeePF, { bold: true, border: true }),
        this.applyCellStyle(deptTotal, { bold: true, border: true })
      ]);
      
      // Add to grand totals
      grandTotalBasic += deptTotalBasic;
      grandTotalEmployerPF += deptTotalEmployerPF;
      grandTotalEmployeePF += deptTotalEmployeePF;
      grandTotal += deptTotal;
      
      currentRow++;

      // Add empty row between departments
      data.push(Array(8).fill(this.applyCellStyle("", {border: false})));
      currentRow++;
    }

    // Add GRAND TOTAL row
    data.push([
      this.applyCellStyle("GRAND TOTAL", { bold: true, border: true, align: "right" }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle(grandTotalBasic, { bold: true, border: true }),
      this.applyCellStyle(grandTotalEmployerPF, { bold: true, border: true }),
      this.applyCellStyle(grandTotalEmployeePF, { bold: true, border: true }),
      this.applyCellStyle(grandTotal, { bold: true, border: true })
    ]);

    // Create worksheet
    const ws = XLSX.utils.aoa_to_sheet(data);
    
    // Apply merges
    ws['!merges'] = merges;
    
    // Set column widths
    const colWidths = [
      { wch: 12 },   // Emp Code
      { wch: 25 },   // Name
      { wch: 20 },   // CID No
      { wch: 15 },   // PPF No
      { wch: 12 },   // Basic Pay
      { wch: 15 },   // Employer PF
      { wch: 15 },   // Employee PF
      { wch: 15 }    // Total
    ];
    
    ws['!cols'] = colWidths;
    
    // Apply Bhutanese currency formatting to currency columns
    this.applyBhutaneseCurrencyFormatting(ws, [4, 5, 6, 7], currentRow);
    
    XLSX.utils.book_append_sheet(wb, ws, 'Department PF');
  } catch (error) {
    console.error('Error in createDepartmentPFSheet:', error);
    throw error;
  }
}
private async createGISSheet(wb: any, payrollsByDepartment: {[key: string]: PayrollData[]}): Promise<void> {
  try {
    const data: any[][] = [];

    // Header rows (merged across all columns)
    data.push([
      this.applyCellStyle("Organisation : NGN Technologies Private Limited", { bold: true, align: "left", wrapText: false }),
      ...Array(5).fill(this.applyCellStyle("", {border: false}))
    ]);

    data.push([
      this.applyCellStyle("TPN No. : NAC00041", { bold: true, align: "left", wrapText: false }),
      ...Array(5).fill(this.applyCellStyle("", {border: false}))
    ]);

    data.push([
      this.applyCellStyle(`GIS Contribution for the month of ${this.getMonthName(this.selectedMonth)} ${this.selectedYear}`, 
        { bold: true, align: "center", wrapText: false }),
      ...Array(5).fill(this.applyCellStyle("", {border: false}))
    ]);

    // Empty row
    data.push(Array(6).fill(this.applyCellStyle("", {border: false})));

   

    let currentRow = data.length;
    let grandTotalBasic = 0;
    let grandTotalGIS = 0;

    // Define the specific department sequence
    const departmentSequence = [
      'Administration & Management',
      'Finance Division',
      'Xerox Division',
      'Diebold',
      'TSSD',
      'Sales & Marketing Division',
      'Retail Shop',
      'NGN, Phuentsholing',
      'NGN, Gelephu',
      'E_centric'
    ];

    // Get all department names from the data
    const allDepartmentNames = Object.keys(payrollsByDepartment);
    
    // Create the ordered department list
    const orderedDepartments: string[] = [];
    
    departmentSequence.forEach(deptName => {
      const foundDept = allDepartmentNames.find(
        actualDept => actualDept.toLowerCase().includes(deptName.toLowerCase())
      );
      if (foundDept) orderedDepartments.push(foundDept);
    });
    
    allDepartmentNames.forEach(deptName => {
      if (!orderedDepartments.includes(deptName)) orderedDepartments.push(deptName);
    });

    // Track merges for department headers
    const merges: any[] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } }
    ];

    // Process each department
    for (const deptName of orderedDepartments) {
      const departmentPayrolls = payrollsByDepartment[deptName];
      if (!departmentPayrolls || departmentPayrolls.length === 0) continue;

      // Add department header
      const deptRowIndex = data.length;
      data.push([
        this.applyCellStyle(deptName, { bold: true, align: "left", border: false }),
        ...Array(5).fill(this.applyCellStyle("", {border: false}))
      ]);
       // Column headers
    data.push([
      this.applyCellStyle("Emp Code", { bold: true, border: true }),
      this.applyCellStyle("Name", { bold: true, border: true }),
      this.applyCellStyle("CID No", { bold: true, border: true }),
      this.applyCellStyle("Date of Birth", { bold: true, border: true }),
      this.applyCellStyle("Basic Pay", { bold: true, border: true }),
      this.applyCellStyle("GIS Amount", { bold: true, border: true })
    ]);
      // Add merge for department header
      merges.push({ s: { r: deptRowIndex, c: 0 }, e: { r: deptRowIndex, c: 5 } });
      currentRow++;

      let deptTotalBasic = 0;
      let deptTotalGIS = 0;

      // Sort employees by empCode
      const sortedPayrolls = [...departmentPayrolls].sort((a, b) => {
        return a.empCode.toString().localeCompare(b.empCode.toString());
      });

      // Process each employee in the department
      for (const payroll of sortedPayrolls) {
        try {
          const employeeData = await this.http.get<any>(
            `${environment.apiUrl}/api/v1/employees/${payroll.empId}`
          ).toPromise();
          
          let cidNo = 'N/A';
          let dateOfBirth = 'N/A';
          if (employeeData && employeeData.employee) {
            cidNo = employeeData.employee.cidNumber || 'N/A';
            dateOfBirth = employeeData.employee.dateOfBirth || 'N/A';
          }
          
          // Add employee data
          data.push([
            this.applyCellStyle(payroll.empCode, { border: true }),
            this.applyCellStyle(
              `${payroll.firstName} ${payroll.middleName || ''} ${payroll.lastName}`.trim().replace(/\s+/g, ' '),
              { border: true }
            ),
            this.applyCellStyle(cidNo, { border: true }),
            this.applyCellStyle(dateOfBirth, { border: true }),
            this.applyCellStyle(payroll.basic || 0, { border: true }),
            this.applyCellStyle(payroll.gis || 0, { border: true })
          ]);
          
          deptTotalBasic += payroll.basic || 0;
          deptTotalGIS += payroll.gis || 0;
          
          currentRow++;
        } catch (err) {
          console.error(`Error fetching employee data for ${payroll.empId}:`, err);
          data.push([
            this.applyCellStyle(payroll.empCode, { border: true }),
            this.applyCellStyle(
              `${payroll.firstName} ${payroll.lastName}`.trim(),
              { border: true }
            ),
            this.applyCellStyle('N/A', { border: true }),
            this.applyCellStyle('N/A', { border: true }),
            this.applyCellStyle(payroll.basic || 0, { border: true }),
            this.applyCellStyle(payroll.gis || 0, { border: true })
          ]);
          
          deptTotalBasic += payroll.basic || 0;
          deptTotalGIS += payroll.gis || 0;
          
          currentRow++;
        }
      }

      // Add department totals row
      data.push([
        this.applyCellStyle("Total", { bold: true, border: true, align: "right" }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle(deptTotalBasic, { bold: true, border: true }),
        this.applyCellStyle(deptTotalGIS, { bold: true, border: true })
      ]);
      
      // Add to grand totals
      grandTotalBasic += deptTotalBasic;
      grandTotalGIS += deptTotalGIS;
      
      currentRow++;

      // Add empty row between departments
      data.push(Array(6).fill(this.applyCellStyle("", {border: false})));
      currentRow++;
    }

    // Add GRAND TOTAL row
    data.push([
      this.applyCellStyle("GRAND TOTAL", { bold: true, border: true, align: "right" }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle(grandTotalBasic, { bold: true, border: true }),
      this.applyCellStyle(grandTotalGIS, { bold: true, border: true })
    ]);

    // Create worksheet
    const ws = XLSX.utils.aoa_to_sheet(data);
    
    // Apply merges
    ws['!merges'] = merges;
    
    // Set column widths
    const colWidths = [
      { wch: 12 },   // Emp Code
      { wch: 25 },   // Name
      { wch: 20 },   // CID No
      { wch: 15 },   // Date of Birth
      { wch: 12 },   // Basic Pay
      { wch: 15 }    // GIS Amount
    ];
    
    ws['!cols'] = colWidths;
    
    // Apply Bhutanese currency formatting to currency columns
    this.applyBhutaneseCurrencyFormatting(ws, [4, 5], currentRow);
    
    XLSX.utils.book_append_sheet(wb, ws, 'GIS');
  } catch (error) {
    console.error('Error in createGISSheet:', error);
    throw error;
  }
}

private async createLoanRepaySheet(
  wb: any,
  payrollsByDepartment: { [key: string]: PayrollData[] }
): Promise<void> {
  try {
    const data: any[][] = [];

    // Header rows (merged across all columns)
    data.push([
      this.applyCellStyle("Organisation : NGN Technologies Private Limited", { bold: true, align: "left", wrapText: false }),
      ...Array(5).fill(this.applyCellStyle("", {border: false}))
    ]);

    data.push([
      this.applyCellStyle("TPN No. : NAC00041", { bold: true, align: "left", wrapText: false }),
      ...Array(5).fill(this.applyCellStyle("", {border: false}))
    ]);

    data.push([
      this.applyCellStyle(`Loan Repayment for the month of ${this.getMonthName(this.selectedMonth)} ${this.selectedYear}`, 
        { bold: true, align: "center", wrapText: false }),
      ...Array(5).fill(this.applyCellStyle("", {border: false}))
    ]);

    // Empty row
    data.push(Array(6).fill(this.applyCellStyle("", {border: false})));

    let currentRow = data.length;
    let grandTotalLoan = 0;

    // Define the specific department sequence
    const departmentSequence = [
      'Administration & Management',
      'Finance Division',
      'Xerox Division',
      'Diebold',
      'TSSD',
      'Sales & Marketing Division',
      'Retail Shop',
      'NGN, Phuentsholing',
      'NGN, Gelephu',
      'E_centric'
    ];

    // Get all department names from the data
    const allDepartmentNames = Object.keys(payrollsByDepartment);
    
    // Create the ordered department list
    const orderedDepartments: string[] = [];
    
    departmentSequence.forEach(deptName => {
      const foundDept = allDepartmentNames.find(
        actualDept => actualDept.toLowerCase().includes(deptName.toLowerCase())
      );
      if (foundDept) orderedDepartments.push(foundDept);
    });
    
    allDepartmentNames.forEach(deptName => {
      if (!orderedDepartments.includes(deptName)) orderedDepartments.push(deptName);
    });

    // Track merges for department headers
    const merges: any[] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } }
    ];

    // Process each department
    for (const deptName of orderedDepartments) {
      const departmentPayrolls = payrollsByDepartment[deptName];
      if (!departmentPayrolls || departmentPayrolls.length === 0) continue;

      // Filter payrolls with loan amount > 0
      const payrollsWithLoan = departmentPayrolls.filter(payroll => (payroll.loan || 0) > 0);
      if (payrollsWithLoan.length === 0) continue;

      // Add department header
      const deptRowIndex = data.length;
      data.push([
        this.applyCellStyle(deptName, { bold: true, align: "left", border: false }),
        ...Array(5).fill(this.applyCellStyle("", {border: false}))
      ]);
      
      // Column headers
      data.push([
        this.applyCellStyle("Emp Code", { bold: true, border: true }),
        this.applyCellStyle("Name", { bold: true, border: true }),
        this.applyCellStyle("Account Number", { bold: true, border: true }),
        this.applyCellStyle("Loan Account Number", { bold: true, border: true }),
        this.applyCellStyle("Loan Amount", { bold: true, border: true })
      ]);
      
      // Add merge for department header
      merges.push({ s: { r: deptRowIndex, c: 0 }, e: { r: deptRowIndex, c: 5 } });
      currentRow++;

      let deptTotalLoan = 0;

      // Sort employees by empCode
      const sortedPayrolls = [...payrollsWithLoan].sort((a, b) => {
        return a.empCode.toString().localeCompare(b.empCode.toString());
      });

      // Process each employee in the department
      for (const payroll of sortedPayrolls) {
        try {
          const employeeData = await this.http.get<any>(
            `${environment.apiUrl}/api/v1/employees/${payroll.empId}`
          ).toPromise();
          
          let accountNumber = 'N/A';
          let loanAccountNumber = 'N/A';
          
          if (employeeData && employeeData.bankDetails && employeeData.bankDetails.length > 0) {
            // Find primary account for regular payment
            const primaryAccount = employeeData.bankDetails.find((detail: any) => detail.isPrimaryAccount);
            if (primaryAccount) {
              accountNumber = primaryAccount.accountNumber || 'N/A';
            }
            
            // Find loan account
            const loanAccount = employeeData.bankDetails.find((detail: any) => 
              detail.accountType && detail.accountType.toLowerCase() === 'loan'
            );
            
            if (loanAccount) {
              loanAccountNumber = loanAccount.accountNumber || 'N/A';
            }
          }
          
          // Add employee data
          data.push([
            this.applyCellStyle(payroll.empCode, { border: true }),
            this.applyCellStyle(
              `${payroll.firstName} ${payroll.middleName || ''} ${payroll.lastName}`.trim().replace(/\s+/g, ' '),
              { border: true }
            ),
            this.applyCellStyle(accountNumber, { border: true }),
            this.applyCellStyle(loanAccountNumber, { border: true }),
            this.applyCellStyle(payroll.loan || 0, { border: true })
          ]);
          
          deptTotalLoan += payroll.loan || 0;
          currentRow++;
        } catch (err) {
          console.error(`Error fetching employee data for ${payroll.empId}:`, err);
          data.push([
            this.applyCellStyle(payroll.empCode, { border: true }),
            this.applyCellStyle(
              `${payroll.firstName} ${payroll.lastName}`.trim(),
              { border: true }
            ),
            this.applyCellStyle('N/A', { border: true }),
            this.applyCellStyle('N/A', { border: true }),
            this.applyCellStyle(payroll.loan || 0, { border: true })
          ]);
          
          deptTotalLoan += payroll.loan || 0;
          currentRow++;
        }
      }

      // Add department totals row
      data.push([
        this.applyCellStyle("Total", { bold: true, border: true, align: "right" }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle(deptTotalLoan, { bold: true, border: true })
      ]);
      
      // Add to grand totals
      grandTotalLoan += deptTotalLoan;
      currentRow++;

      // Add empty row between departments
      data.push(Array(6).fill(this.applyCellStyle("", {border: false})));
      currentRow++;
    }

    // Add GRAND TOTAL row
    data.push([
      this.applyCellStyle("GRAND TOTAL", { bold: true, border: true, align: "right" }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle("", { border: true }),
      this.applyCellStyle(grandTotalLoan, { bold: true, border: true })
    ]);

    // Create worksheet
    const ws = XLSX.utils.aoa_to_sheet(data);
    
    // Apply merges
    ws['!merges'] = merges;
    
    // Set column widths
    const colWidths = [
      { wch: 12 },   // Emp Code
      { wch: 25 },   // Name
      { wch: 20 },   // Account Number
      { wch: 20 },   // Loan Account Number
      { wch: 15 }    // Loan Amount
    ];
    
    ws['!cols'] = colWidths;
    
    // Apply Bhutanese currency formatting to currency columns
    this.applyBhutaneseCurrencyFormatting(ws, [4], currentRow);
    
    XLSX.utils.book_append_sheet(wb, ws, 'Loan Repayment');
  } catch (error) {
    console.error('Error in createLoanRepaySheet:', error);
    throw error;
  }
}

  // AG Grid hooks and helpers
  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridApi.setGridOption('paginationPageSize', 10);
    this.gridApi.setGridOption('quickFilterText', this.searchTerm);
  }

  private syncRowData(): void {
    this.rowData = this.filteredPayrolls;
    if (this.gridApi) {
      this.gridApi.refreshCells({ force: true });
    }
  }

  private formatCurrency(value: any): string {
    const num = Number(value || 0);
    return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  onCellClicked(event: any): void {
    const target = event.event?.target as HTMLElement;
    const clicked = target?.closest('[data-action]') as HTMLElement | null;
    if (!clicked) return;
    const action = clicked.getAttribute('data-action');
    const empId = clicked.getAttribute('data-emp-id') || '';
    if (!empId) return;
    if (action === 'view-tds') {
      this.router.navigate(['view/tds', empId], { queryParams: { year: this.selectedYear, month: this.selectedMonth } });
    } else if (action === 'view-payslip') {
      this.router.navigate(['view/pay-slip', empId], { queryParams: { year: this.selectedYear, month: this.selectedMonth } });
    }
  }
}