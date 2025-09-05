import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule, HttpParams } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../../environments/environment';
import * as XLSX from "xlsx-js-style";
import { FilterService } from 'src/app/services/payrollfilterservice';
import { Subscription } from 'rxjs';
import { toWords } from "number-to-words";
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridApi, GridReadyEvent } from 'ag-grid-community';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';

// Register AG Grid modules
ModuleRegistry.registerModules([AllCommunityModule]);

interface PaymentLetter {
  empCode: string;
  name: string;
  accountNumber: string;
  amount: number;
  netSalary?: number;
  status: string;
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
  selector: 'app-payment-letter',
  standalone: true,
  imports: [CommonModule, HttpClientModule, FormsModule, AgGridModule],
  templateUrl: './payment-letter.component.html',
  styleUrl: './payment-letter.component.scss'
})
export class PaymentLetterComponent implements OnInit, OnDestroy {
  paymentLetters: PaymentLetter[] = [];
  loading: boolean = false;
  error: string = '';
  dataLoaded: boolean = false;
  loadingProgress: number = 0;
  private loadingInterval: any;

  // AG Grid
  rowData: any[] = [];
  private gridApi!: GridApi;
  columnDefs: ColDef[] = [
    { headerName: 'Employee ID', field: 'empCode', minWidth: 140, sortable: true, filter: true },
    { headerName: 'Name', field: 'name', flex: 1, minWidth: 220, sortable: true, filter: true },
    { headerName: 'Account Number', field: 'accountNumber', minWidth: 200, sortable: true, filter: true },
    { headerName: 'Amount (Nu)', field: 'amount', minWidth: 140, sortable: true, filter: 'agNumberColumnFilter',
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

  // Filter properties
  branchId: string = '';
  departmentId: string = '';
  year: string = '';
  month: string = '';
  searchTerm: string = '';
  allPayrolls: PayrollData[] = [];
  filteredPayrolls: PayrollData[] = [];

  private filterSubscription: Subscription;
  private allDepartments: any[] = [];

  constructor(private http: HttpClient, private filterService: FilterService) {}

  ngOnInit(): void {
    // Subscribe to filter changes from parent component
    this.filterSubscription = this.filterService.currentFilters.subscribe(filters => {
      this.applyFilters(filters);
    });
    
    // Also get the current filter state immediately in case it's already available
    const currentFilters = this.filterService.getCurrentFilters();
    if (currentFilters && (currentFilters.year || currentFilters.payrolls?.length > 0)) {
      this.applyFilters(currentFilters);
    }

    // Load departments for mapping department names
    this.loadDepartments();
  }
  
  ngOnDestroy(): void {
    if (this.filterSubscription) {
      this.filterSubscription.unsubscribe();
    }
    if (this.loadingInterval) {
      clearInterval(this.loadingInterval);
    }
  }

  private loadDepartments(): void {
    this.http.get<any>(`${environment.apiUrl}/api/v1/departments`).subscribe({
      next: (response) => {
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

  private applyFilters(filters: any): void {
    // Update local filter properties
    this.branchId = filters.branchId || '';
    this.departmentId = filters.departmentId || '';
    this.year = filters.year || '';
    this.month = filters.month || '';
    this.searchTerm = filters.searchTerm || '';
    
    // If we have payroll data from the main component, use it
    if (filters.payrolls && filters.payrolls.length > 0) {
      this.allPayrolls = filters.payrolls;
      this.processFilteredPayrolls(filters.filteredPayrolls || filters.payrolls);
      this.dataLoaded = true;
      // Apply quick filter to grid if available
      if (this.gridApi) {
        this.gridApi.setGridOption('quickFilterText', this.searchTerm);
      }
    } else if (this.year && this.month && !this.dataLoaded) {
      // Only load from API if we haven't loaded data yet and have year/month
      this.loadPayrollData();
    } else if (!this.year || !this.month) {
      // Clear data if no year/month selected
      this.paymentLetters = [];
      this.dataLoaded = true;
    }
  }

  private async loadPayrollData(): Promise<void> {
    if (!this.year || !this.month) {
      return;
    }

    this.loading = true;
    this.dataLoaded = false;
    this.loadingProgress = 0;
    this.error = '';
    
    // Start progress animation
    this.loadingInterval = setInterval(() => {
      if (this.loadingProgress < 90) {
        this.loadingProgress += 10;
      }
    }, 300);
    
    try {
      // Format month to remove leading zero if needed
      const formattedMonth = this.month.startsWith('0') ? this.month.substring(1) : this.month;
      
      let params = new HttpParams();
      if (formattedMonth) params = params.set('month', formattedMonth);
      if (this.year) params = params.set('year', this.year);
      
      // Ensure minimum loading time of 3 seconds
      const [response] = await Promise.all([
        this.http.get<any>(
          `${environment.payrollApiUrl}/api/payRoll/viewAllEmployeePayroll`,
          { params }
        ).toPromise(),
        new Promise(resolve => setTimeout(resolve, 3000))
      ]);
      
      let payrollData: PayrollData[] = [];
      
      // Handle the response format
      if (response && typeof response === 'object') {
        if (response.empId) {
          payrollData = [response]; // Single object
        } else if (response.data && Array.isArray(response.data)) {
          payrollData = response.data;
        } else if (response.payrolls && Array.isArray(response.payrolls)) {
          payrollData = response.payrolls;
        } else if (Array.isArray(response)) {
          payrollData = response;
        }
      }
      
      this.allPayrolls = payrollData;
      
      // Apply filters to get filtered payrolls
      const filtered = this.applyPayrollFilters(payrollData);
      await this.processFilteredPayrolls(filtered);
      
    } catch (err: any) {
      console.error('Error loading payroll data:', err);
      this.handleError(err);
    } finally {
      clearInterval(this.loadingInterval);
      this.loadingProgress = 100;
      
      // Small delay to show 100% completion
      setTimeout(() => {
        this.loading = false;
        this.dataLoaded = true;
      }, 300);
    }
  }

  private applyPayrollFilters(payrolls: PayrollData[]): PayrollData[] {
    let filtered = [...payrolls];
    
    // Apply branch filter
    if (this.branchId) {
      filtered = filtered.filter(payroll => payroll.branchId === this.branchId);
    }
    
    // Apply department filter
    if (this.departmentId) {
      filtered = filtered.filter(payroll => payroll.deptId === this.departmentId);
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
    
    return filtered;
  }

  private async processFilteredPayrolls(payrollData: PayrollData[]): Promise<void> {
    if (!payrollData || payrollData.length === 0) {
      this.paymentLetters = [];
      return;
    }

    const processedData: PaymentLetter[] = [];
    
    for (let i = 0; i < payrollData.length; i++) {
      const payroll = payrollData[i];
      
      try {
        // Fetch employee details including bank information
        const employeeData = await this.http.get<EmployeeData>(
          `${environment.apiUrl}/api/v1/employees/${payroll.empId}`
        ).toPromise();
        
        let accountNumber = 'N/A';
        
        if (employeeData && employeeData.bankDetails && employeeData.bankDetails.length > 0) {
          // Find primary account or use first account
          const primaryAccount = employeeData.bankDetails.find(detail => detail.isPrimaryAccount) || 
                                 employeeData.bankDetails[0];
          accountNumber = primaryAccount.accountNumber || 'N/A';
        }
        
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
        
        processedData.push({
          empCode: payroll.empCode,
          name: `${payroll.firstName} ${payroll.middleName || ''} ${payroll.lastName}`.trim().replace(/\s+/g, ' '),
          accountNumber: accountNumber,
          amount: payroll.netSalary || 0,
          status: payroll.paymentStatus || 'Unknown',
          empId: payroll.empId,
          deptName: deptName
        });
        
      } catch (err) {
        console.error(`Error fetching employee data for ${payroll.empId}:`, err);
        // Add basic record even if employee details fail
        processedData.push({
          empCode: payroll.empCode,
          name: `${payroll.firstName} ${payroll.lastName}`.trim(),
          accountNumber: 'N/A',
          amount: payroll.netSalary || 0,
          status: payroll.paymentStatus || 'Error',
          empId: payroll.empId,
          deptName: payroll.deptName || 'Unknown Department'
        });
      }
    }
    
    this.paymentLetters = processedData;
    this.syncRowData();
  }

  private handleError(err: any): void {
    console.error('Error in Payment Letter component:', err);
    
    if (err.status === 400) {
      this.error = 'Invalid request. Please check the selected date parameters.';
    } else if (err.status === 404) {
      this.error = 'Payroll data not found for the selected period.';
    } else if (err.status === 0) {
      this.error = 'Cannot connect to the server. Please check if the API server is running.';
    } else if (err.status === 500) {
      this.error = 'Server error. Please try again later.';
    } else {
      this.error = 'Failed to load payment data. Please try again later.';
    }
    
    this.paymentLetters = [];
  }

  getStatusClass(status: string): string {
    if (!status) return 'status';
    
    switch (status.toLowerCase()) {
      case 'approved':
      case 'processed':
      case 'completed':
        return 'status status-approved';
      case 'pending':
      case 'processing':
        return 'status status-pending';
      case 'rejected':
      case 'failed':
      case 'error':
        return 'status status-rejected';
      default:
        return 'status';
    }
  }

  getTotalAmount(): number {
    return this.paymentLetters.reduce((total, letter) => total + (letter.amount || 0), 0);
  }

  viewDetails(letter: PaymentLetter): void {
    alert(`Details for ${letter.name}\nEmployee ID: ${letter.empCode}\nDepartment: ${letter.deptName}\nAccount: ${letter.accountNumber}\nAmount: Nu. ${letter.amount}\nStatus: ${letter.status}`);
  }

  async exportToExcel(): Promise<void> {
    try {
      if (this.paymentLetters.length === 0) {
        alert('No data to export');
        return;
      }

      const wb = XLSX.utils.book_new();
      
      // Group payrolls by department
      const payrollsByDepartment: {[key: string]: PaymentLetter[]} = {};
      
      this.paymentLetters.forEach(letter => {
        const deptName = letter.deptName || 'Unknown Department';
        if (!payrollsByDepartment[deptName]) {
          payrollsByDepartment[deptName] = [];
        }
        payrollsByDepartment[deptName].push(letter);
      });
      
      // Sort each department's employees by empCode in ascending order
      for (const deptName in payrollsByDepartment) {
        if (payrollsByDepartment.hasOwnProperty(deptName)) {
          payrollsByDepartment[deptName].sort((a, b) => {
            return a.empCode.localeCompare(b.empCode, undefined, { numeric: true, sensitivity: 'base' });
          });
        }
      }
      
      // Create the payment letter sheet with department grouping
      await this.createPaymentLetterSheet(wb, payrollsByDepartment);
      
      const monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];
      const monthName = monthNames[parseInt(this.month) - 1] || 'Unknown';
      
      const fileName = `Payment_Letter_${monthName}_${this.year}.xlsx`;
      XLSX.writeFile(wb, fileName);
      
    } catch (error) {
      console.error('Error generating Excel file:', error);
      alert('Error generating Excel file. Please try again.');
    }
  }

  // Helper method to apply cell styling (same as in PayRollComponent)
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

  // Helper method to get month name
  private getMonthName(monthValue: string): string {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const monthIndex = parseInt(monthValue) - 1;
    return monthNames[monthIndex] || 'Unknown Month';
  }

  // Helper method to convert number to words
  private numberToWords(amount: number): string {
    return "Ngultrum " + toWords(amount).replace(/,/g, "") + " ";
  }

  private async createPaymentLetterSheet(wb: any, payrollsByDepartment: {[key: string]: PaymentLetter[]}): Promise<void> {
    try {
      const data: any[][] = [];

     
      data.push([
        this.applyCellStyle("", { bold: true, align: "left", wrapText: false }),
        ...Array(3).fill(this.applyCellStyle("", {border: false}))
      ]);

      
      data.push([
        this.applyCellStyle("", { bold: true, align: "left", wrapText: false }),
        ...Array(3).fill(this.applyCellStyle("", {border: false}))
      ]);

      
      data.push([
        this.applyCellStyle("", { bold: true, align: "left", wrapText: false }),
        ...Array(3).fill(this.applyCellStyle("", {border: false}))
      ]);

      // Empty row
      data.push(Array(4).fill(this.applyCellStyle("", {border: false})));
      
      // Ref No. and Date
      data.push([
        this.applyCellStyle(
          `NGN/Acct-Salary-${this.getMonthName(this.month)}-${this.year}/008`,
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
      data.push(Array(4).fill(this.applyCellStyle("", {border: false})));

      // Subject line
      data.push([
        this.applyCellStyle(
          `Sub:   Salary for the month of ${this.getMonthName(this.month)} ${this.year}`,
          { bold: true, align: "left" }
        ),
        ...Array(3).fill(this.applyCellStyle("", {border: false}))
      ]);

      // Empty row
      data.push(Array(4).fill(this.applyCellStyle("", {border: false})));

      // Sir
      data.push([this.applyCellStyle("Sir,", { align: "left" }), ...Array(3).fill("")]);

      // Cheque + Amount line
      data.push([
        this.applyCellStyle(
          `Please find cheque No. ................... dt. ...................... amounting to Nu. `,
          { align: "left", wrapText: true }
        ),
        ...Array(3).fill(this.applyCellStyle("", {border: false}))
      ]);

      // Cheque details line 2
      data.push([
        this.applyCellStyle(
          `${this.getTotalAmount().toFixed(2)}, Please credit our below staff account with respective amount.`,
          { align: "left", wrapText: true }
        ),
        ...Array(3).fill(this.applyCellStyle("", {border: false}))
      ]);

      // Empty row
      data.push(Array(4).fill(this.applyCellStyle("", {border: false})));

      // Column headers
      data.push([
        this.applyCellStyle("Employee ID", { bold: true, border: true }),
        this.applyCellStyle("Name", { bold: true, border: true }),
        this.applyCellStyle("Account Number", { bold: true, border: true }),
        this.applyCellStyle("Amount", { bold: true, border: true, align: "right" })
      ]);

      // Track merges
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
      let currentRow = data.length;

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
      
      // First add departments that match our sequence
      departmentSequence.forEach(deptName => {
        const foundDept = allDepartmentNames.find(
          actualDept => actualDept.toLowerCase().includes(deptName.toLowerCase())
        );
        if (foundDept) orderedDepartments.push(foundDept);
      });
      
      // Then add any remaining departments
      allDepartmentNames.forEach(deptName => {
        if (!orderedDepartments.includes(deptName)) orderedDepartments.push(deptName);
      });

      // Process each department
      for (const deptName of orderedDepartments) {
        const departmentPayrolls = payrollsByDepartment[deptName];
        if (!departmentPayrolls || departmentPayrolls.length === 0) continue;

        const deptRowIndex = data.length;

        // Add Department Header Row
        data.push([
          this.applyCellStyle(deptName, { bold: true, border: true, align: "left" }),
          ...Array(3).fill(this.applyCellStyle("", {border: true}))
        ]);

        // Merge department heading
        merges.push({ s: { r: deptRowIndex, c: 0 }, e: { r: deptRowIndex, c: 3 } });

        // Process each employee in the department (already sorted by empCode)
        let deptTotal = 0;

        for (const letter of departmentPayrolls) {
          data.push([
            this.applyCellStyle(letter.empCode, { border: true }),
            this.applyCellStyle(letter.name, { border: true }),
            this.applyCellStyle(letter.accountNumber, { border: true }),
            this.applyCellStyle(letter.amount, { border: true, align: "right" })
          ]);

          deptTotal += letter.amount || 0;
          currentRow++;
        }

        // Department Total row
        data.push([
          this.applyCellStyle("Total", { bold: true, border: true, align: "right" }),
          this.applyCellStyle("", { border: true }),
          this.applyCellStyle("", { border: true }),
          this.applyCellStyle(deptTotal, { bold: true, border: true, align: "right" })
        ]);

        // Add to grand total
        grandTotal += deptTotal;
        currentRow += 2; // Department header + total row

        // Empty row after department
        data.push(Array(4).fill(this.applyCellStyle("", {border: false})));
        currentRow++;
      }

      // Grand Total
      data.push([
        this.applyCellStyle("Grand Total", { bold: true, border: true, align: "right" }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle("", { border: true }),
        this.applyCellStyle(grandTotal, { bold: true, border: true, align: "right" })
      ]);

      // Amount in words
      const amountWordsRowIndex = data.length;
      data.push([
        this.applyCellStyle(
          `(${this.numberToWords(grandTotal)} only.)`,
          { italic: true, align: "left", wrapText: true, bold: true }
        ),
        ...Array(3).fill(this.applyCellStyle("", {border: false}))
      ]);

      // Merge across all 4 columns (A:D)
      merges.push({
        s: { r: amountWordsRowIndex, c: 0 },
        e: { r: amountWordsRowIndex, c: 3 }
      });

      // Empty row
      data.push(Array(4).fill(this.applyCellStyle("", {border: false})));

      // Signature block
      data.push([
        this.applyCellStyle("", {border: false}),
        this.applyCellStyle("", {border: false}),
        this.applyCellStyle("Yamuna Rai", { bold: true, align: "center" }),
        this.applyCellStyle("", {border: false})
      ]);
      data.push([
        this.applyCellStyle("", {border: false}),
        this.applyCellStyle("", {border: false}),
        this.applyCellStyle("Director", { bold: true, align: "center" }),
        this.applyCellStyle("", {border: false})
      ]);

      // Create worksheet
      const ws = XLSX.utils.aoa_to_sheet(data);

      // Apply merges
      ws["!merges"] = merges;

      // Set column widths
      ws["!cols"] = [
        { wch: 15 },  // Employee ID
        { wch: 30 },  // Name
        { wch: 25 },  // Account Number
        { wch: 15 }   // Amount
      ];

      XLSX.utils.book_append_sheet(wb, ws, "Payment Letter");
    } catch (error) {
      console.error("Error in createPaymentLetterSheet:", error);
      throw error;
    }
  }

  // Public method to reload data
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