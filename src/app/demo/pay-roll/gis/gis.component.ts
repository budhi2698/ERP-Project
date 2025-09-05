import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../../environments/environment';
import { FilterService } from '../../../services/payrollfilterservice';
import { Subscription } from 'rxjs';

import * as XLSX from "xlsx-js-style";
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridApi, GridReadyEvent } from 'ag-grid-community';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';

// Register AG Grid modules
ModuleRegistry.registerModules([AllCommunityModule]);


interface PaymentLetter {
  empCode: string;
  name: string;
  cidNo: string;
  dateOfBirth: string;
  basicPay: number;
  gisAmount: number;
  empId?: string;
  deptName?: string;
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
  bankDetails: any[];
  history: any[];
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

@Component({
  selector: 'app-gis',
  standalone: true,
  imports: [CommonModule, HttpClientModule, FormsModule, AgGridModule],
  templateUrl: './gis.component.html',
  styleUrl: './gis.component.scss'
})
export class GISComponent implements OnInit, OnDestroy {
  paymentLetters: PaymentLetter[] = [];
  filteredPaymentLetters: PaymentLetter[] = [];
  loading: boolean = false;
  error: string = '';
  selectedMonth: string = '';
  selectedYear: string = '';
  searchTerm: string = '';
  apiBaseUrl: string = environment.apiUrl;
  payrollApiUrl: string = environment.payrollApiUrl;
  dataLoaded: boolean = false;
  private allDepartments: Department[] = [];

  // AG Grid
  rowData: any[] = [];
  private gridApi!: GridApi;
  columnDefs: ColDef[] = [
    { headerName: 'Employee ID', field: 'empCode', minWidth: 130, sortable: true, filter: true },
    { headerName: 'Name', field: 'name', flex: 1, minWidth: 200, sortable: true, filter: true },
    { headerName: 'CID No', field: 'cidNo', minWidth: 150, sortable: true, filter: true },
    { headerName: 'Date of Birth', field: 'dateOfBirth', minWidth: 140, sortable: true, filter: true,
      valueFormatter: (p) => this.formatDate(p.value) },
    { headerName: 'Basic Pay', field: 'basicPay', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value), cellClass: 'text-right' },
    { headerName: 'GIS AMT', field: 'gisAmount', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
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

  // Date filter options
  years: string[] = [];
  months: { value: string; name: string }[] = [];
  
  // Filter properties from parent component
  private branchId: string = '';
  private departmentId: string = '';
  private payrolls: PayrollData[] = [];
  private filterSubscription: Subscription;

  // Department sequence for ordering
  private departmentSequence = [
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

  constructor(private http: HttpClient, private filterService: FilterService) {}

  ngOnInit(): void {
    this.initializeYears();
    this.initializeMonths();
    
    // Subscribe to filter changes from parent component
    this.filterSubscription = this.filterService.currentFilters.subscribe(filters => {
      this.applyFilters(filters);
    });
    
    // Load departments for mapping department names
    this.loadDepartments();
    
    // Load initial data
    this.loadData();
  }
  
  ngOnDestroy(): void {
    // Clean up subscription
    if (this.filterSubscription) {
      this.filterSubscription.unsubscribe();
    }
  }

  // Load departments for department name mapping
  private loadDepartments(): void {
    this.http.get<any>(`${this.apiBaseUrl}/api/v1/departments`).subscribe({
      next: (response) => {
        // Handle different response formats
        if (response && Array.isArray(response)) {
          this.allDepartments = response;
        } else if (response?.data && Array.isArray(response.data)) {
          this.allDepartments = response.data;
        } else {
          console.warn('Unexpected departments response format:', response);
          this.allDepartments = [];
        }
      },
      error: (err) => {
        console.error('Failed to load departments:', err);
        this.allDepartments = [];
      }
    });
  }

  // Initialize years list
  private initializeYears(): void {
    const currentYear = new Date().getFullYear();
    this.years = Array.from({length: 10}, (_, i) => (currentYear - i).toString());
  }

  // Initialize months list
  private initializeMonths(): void {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    
    this.months = monthNames.map((name, index) => ({
      value: (index + 1).toString().padStart(2, '0'),
      name: name
    }));
  }

  // Apply filters from the service
  private applyFilters(filters: any): void {
    // Store filter values locally
    this.branchId = filters.branchId || '';
    this.departmentId = filters.departmentId || '';
    this.selectedYear = filters.year || '';
    this.selectedMonth = filters.month || '';
    this.searchTerm = filters.searchTerm || '';
    this.payrolls = filters.payrolls || [];
    
    // If we have filtered payrolls, use them
    if (this.payrolls && this.payrolls.length > 0) {
      this.processPayrollData(this.payrolls);
    } else if (this.selectedYear && this.selectedMonth) {
      // Otherwise load from API if we have date filters
      this.loadData();
    }
    
    // Apply search filter
    this.applySearchFilter();
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchTerm);
    }
  }

  onYearChange(year: string): void {
    this.selectedYear = year;
    this.loadData();
  }

  onMonthChange(month: string): void {
    this.selectedMonth = month;
    this.loadData();
  }

  onSearch(searchTerm: string): void {
    this.searchTerm = searchTerm;
    this.applySearchFilter();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.applySearchFilter();
  }

  // Apply search filter to payment letters
  private applySearchFilter(): void {
    if (!this.searchTerm) {
      this.filteredPaymentLetters = [...this.paymentLetters];
      this.syncRowData();
      return;
    }
    
    const term = this.searchTerm.toLowerCase();
    this.filteredPaymentLetters = this.paymentLetters.filter(letter => 
      letter.name.toLowerCase().includes(term) ||
      letter.cidNo.toLowerCase().includes(term) ||
      letter.empCode.toLowerCase().includes(term)
    );
    this.syncRowData();
  }

  async loadData(): Promise<void> {
    if (!this.selectedYear || !this.selectedMonth) {
      return;
    }
    
    this.loading = true;
    this.error = '';
    this.dataLoaded = true;
    
    try {
      // Convert month to the format API expects (remove leading zero)
      const formattedMonth = this.selectedMonth.startsWith('0') 
        ? this.selectedMonth.substring(1) 
        : this.selectedMonth;
      
      // If we have filtered payrolls from parent, use them
      if (this.payrolls && this.payrolls.length > 0) {
        await this.processPayrollData(this.payrolls);
        return;
      }
      
      // Otherwise fetch from API
      const payrollData = await this.http.get<any>(
        `${this.payrollApiUrl}/api/payRoll/viewAllEmployeePayroll`,
        { 
          params: { 
            year: this.selectedYear,
            month: formattedMonth
          } 
        }
      ).toPromise();
      
      let processedPayrollData: PayrollData[] = [];
      
      // Handle different response formats
      if (payrollData && Array.isArray(payrollData)) {
        processedPayrollData = payrollData;
      } else if (payrollData?.data && Array.isArray(payrollData.data)) {
        processedPayrollData = payrollData.data;
      } else if (payrollData?.payrolls && Array.isArray(payrollData.payrolls)) {
        processedPayrollData = payrollData.payrolls;
      }
      
      if (!processedPayrollData || processedPayrollData.length === 0) {
        this.paymentLetters = [];
        this.filteredPaymentLetters = [];
        this.loading = false;
        return;
      }
      
      await this.processPayrollData(processedPayrollData);
    } catch (err: any) {
      console.error('Error loading GIS data:', err);
      
      if (err.status === 400) {
        this.error = 'Invalid request parameters. Please check the date format.';
      } else if (err.status === 404) {
        this.error = 'API endpoint not found. Please check the server URL.';
      } else if (err.status === 0) {
        this.error = 'Cannot connect to the server. Please check if the API server is running.';
      } else if (err.status === 500) {
        this.error = 'Server error. Please try again later.';
      } else {
        this.error = 'Failed to load GIS data. Please try again later.';
      }
      
      this.paymentLetters = [];
      this.filteredPaymentLetters = [];
    } finally {
      this.loading = false;
    }
  }

  // Process payroll data to create GIS records
  private async processPayrollData(payrollData: PayrollData[]): Promise<void> {
    const processedData: PaymentLetter[] = [];
    
    for (const payroll of payrollData) {
      // Apply filters if they exist
      if (this.branchId && payroll.branchId !== this.branchId) continue;
      if (this.departmentId && payroll.deptId !== this.departmentId) continue;
      
      try {
        // Fetch employee details
        const employeeData = await this.http.get<EmployeeData>(
          `${this.apiBaseUrl}/api/v1/employees/${payroll.empId}`
        ).toPromise();
        
        // Get department name
        let deptName = 'Unknown Department';
        if (payroll.deptName) {
          deptName = payroll.deptName;
        } else if (payroll.deptId) {
          // Try to find department name from allDepartments
          const dept = this.allDepartments.find(d => 
            d.dept_id === payroll.deptId || d.id === payroll.deptId || d.deptId === payroll.deptId
          );
          if (dept) {
            deptName = dept.dept_name || dept.name || 'Unknown Department';
          }
        }
        
        if (employeeData && employeeData.employee) {
          processedData.push({
            empCode: payroll.empCode,
            name: `${payroll.firstName} ${payroll.middleName || ''} ${payroll.lastName}`.trim().replace(/\s+/g, ' '),
            cidNo: employeeData.employee.cidNumber || 'N/A',
            dateOfBirth: employeeData.employee.dateOfBirth,
            basicPay: payroll.basic || 0,
            gisAmount: payroll.gis || 0,
            empId: payroll.empId,
            deptName: deptName
          });
        } else {
          // Add basic record even if employee details fail
          processedData.push({
            empCode: payroll.empCode,
            name: `${payroll.firstName} ${payroll.lastName}`.trim(),
            cidNo: 'N/A',
            dateOfBirth: 'N/A',
            basicPay: payroll.basic || 0,
            gisAmount: payroll.gis || 0,
            empId: payroll.empId,
            deptName: deptName
          });
        }
      } catch (err) {
        console.error(`Error fetching employee data for ${payroll.empId}:`, err);
        // Add basic record even if employee details fail
        processedData.push({
          empCode: payroll.empCode,
          name: `${payroll.firstName} ${payroll.lastName}`.trim(),
          cidNo: 'N/A',
          dateOfBirth: 'N/A',
          basicPay: payroll.basic || 0,
          gisAmount: payroll.gis || 0,
          empId: payroll.empId,
          deptName: payroll.deptName || 'Unknown Department'
        });
      }
    }
    
    this.paymentLetters = processedData;
    this.applySearchFilter();
  }

  // Format date for display
  formatDate(dateString: string): string {
    if (!dateString || dateString === 'N/A') return 'N/A';
    
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString();
    } catch (e) {
      return 'N/A';
    }
  }

  // Replace the exportToExcel method with this corrected version:
async exportToExcel(): Promise<void> {
  try {
    if (this.paymentLetters.length === 0) {
      alert('No data to export');
      return;
    }

    // Create a new workbook
    const wb = XLSX.utils.book_new();
    
    // Group payment letters by department
    const payrollsByDepartment: {[key: string]: PayrollData[]} = {};
    
    // Convert payment letters to payroll data format for consistency
    this.paymentLetters.forEach(letter => {
      const deptName = letter.deptName || 'Unknown Department';
      
      if (!payrollsByDepartment[deptName]) {
        payrollsByDepartment[deptName] = [];
      }
      
      // Create a PayrollData-like object from PaymentLetter
      const payrollData: PayrollData = {
        empId: letter.empId || '',
        empCode: letter.empCode,
        lastName: letter.name.split(' ').pop() || '',
        firstName: letter.name.split(' ')[0] || '',
        otherDeduction: 0,
        taxDeducted: 0,
        grossSalary: 0,
        paymentReference: '',
        statutoryContributions: 0,
        salaryMonth: '',
        benefits: 0,
        healthTax: 0,
        paymentStatus: '',
        allowance: 0,
        totalDeductions: 0,
        payrollId: '',
        nationality: '',
        middleName: null,
        cidNumber: letter.cidNo !== 'N/A' ? letter.cidNo : null,
        hireDate: '',
        netSalary: 0,
        gender: '',
        basic: letter.basicPay,
        tds: 0,
        gis: letter.gisAmount,
        gpf: 0,
        lwp: 0,
        orgName: '',
        branchId: '',
        deptName: letter.deptName
      };
      
      payrollsByDepartment[deptName].push(payrollData);
    });
    
    // Create the GIS sheet using the same pattern as createGISSheet
    await this.createGISSheet(wb, payrollsByDepartment);
    
    // Generate the Excel file
    const monthName = this.getMonthName(this.selectedMonth);
    const fileName = `GIS_Contribution_${monthName}_${this.selectedYear}.xlsx`;
    XLSX.writeFile(wb, fileName);
    
  } catch (error) {
    console.error('Error generating Excel file:', error);
    alert('Error generating Excel file. Please try again.');
  }
}

// Add this helper method to get month name
private getMonthName(monthValue: string): string {
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const monthIndex = parseInt(monthValue, 10) - 1;
  return monthNames[monthIndex] || 'Unknown Month';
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

    const monthName = this.getMonthName(this.selectedMonth);
    data.push([
      this.applyCellStyle(`GIS Contribution for the month of ${monthName} ${this.selectedYear}`, 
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
          // For date of birth, we need to fetch employee data
          let dateOfBirth = 'N/A';
          if (payroll.empId) {
            const employeeData = await this.http.get<any>(
              `${environment.apiUrl}/api/v1/employees/${payroll.empId}`
            ).toPromise();
            
            if (employeeData && employeeData.employee) {
              dateOfBirth = employeeData.employee.dateOfBirth || 'N/A';
            }
          }
          
          // Add employee data
          data.push([
            this.applyCellStyle(payroll.empCode, { border: true }),
            this.applyCellStyle(
              `${payroll.firstName} ${payroll.middleName || ''} ${payroll.lastName}`.trim().replace(/\s+/g, ' '),
              { border: true }
            ),
            this.applyCellStyle(payroll.cidNumber || 'N/A', { border: true }),
            this.applyCellStyle(dateOfBirth, { border: true }),
            this.applyCellStyle(payroll.basic || 0, { border: true }),
            this.applyCellStyle(payroll.gis || 0, { border: true })
          ]);
          
          deptTotalBasic += payroll.basic || 0;
          deptTotalGIS += payroll.gis || 0;
          
          currentRow++;
        } catch (err) {
          console.error(`Error processing payroll data for ${payroll.empCode}:`, err);
          // Add employee data even if we can't fetch additional details
          data.push([
            this.applyCellStyle(payroll.empCode, { border: true }),
            this.applyCellStyle(
              `${payroll.firstName} ${payroll.middleName || ''} ${payroll.lastName}`.trim().replace(/\s+/g, ' '),
              { border: true }
            ),
            this.applyCellStyle(payroll.cidNumber || 'N/A', { border: true }),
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

// Add this helper method to apply cell styling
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

  // Helper method to group payment letters by department
  private groupPaymentLettersByDepartment(): {[key: string]: PaymentLetter[]} {
    const grouped: {[key: string]: PaymentLetter[]} = {};
    
    this.paymentLetters.forEach(letter => {
      const deptName = letter.deptName || 'Unknown Department';
      
      if (!grouped[deptName]) {
        grouped[deptName] = [];
      }
      
      grouped[deptName].push(letter);
    });
    
    return grouped;
  }

  // Get departments in the specified order
  private getOrderedDepartments(groupedData: {[key: string]: PaymentLetter[]}): string[] {
    const allDepartmentNames = Object.keys(groupedData);
    const orderedDepartments: string[] = [];
    
    // First add departments in the specified sequence
    this.departmentSequence.forEach(deptName => {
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
    
    return orderedDepartments;
  }

  // Helper method to apply Bhutanese currency formatting
  private applyBhutaneseCurrencyFormatting(worksheet: any, currencyColumns: number[], rowCount: number): void {
    // Define the Bhutanese currency format
    const bhutaneseFormat = '#,##0.00';
    
    // Apply formatting to specified columns
    currencyColumns.forEach(colIndex => {
      const colLetter = XLSX.utils.encode_col(colIndex);
      
      // Apply formatting to all data rows (skip headers which are usually in rows 1-4)
      for (let row = 5; row <= rowCount + 5; row++) {
        const cellAddress = `${colLetter}${row}`;
        
        if (worksheet[cellAddress]) {
          // Add custom number format
          worksheet[cellAddress].z = bhutaneseFormat;
        }
      }
    });
  }

  // AG Grid helpers
  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridApi.setGridOption('paginationPageSize', 10);
    this.gridApi.setGridOption('quickFilterText', this.searchTerm);
  }

  private syncRowData(): void {
    this.rowData = this.filteredPaymentLetters;
    if (this.gridApi) {
      this.gridApi.refreshCells({ force: true });
    }
  }

  private formatCurrency(value: any): string {
    const num = Number(value || 0);
    return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}