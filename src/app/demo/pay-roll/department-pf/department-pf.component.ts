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
  ppfNo: string;
  basicPay: number;
  employerContribution: number;
  employeeContribution: number;
  total: number;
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

@Component({
  selector: 'app-department-pf',
  standalone: true,
  imports: [CommonModule, HttpClientModule, FormsModule, AgGridModule],
  templateUrl: './department-pf.component.html',
  styleUrl: './department-pf.component.scss'
})
export class DepartmentPfComponent implements OnInit, OnDestroy {
  paymentLetters: PaymentLetter[] = [];
  loading: boolean = false;
  error: string = '';
  selectedMonth: string = new Date().toISOString().slice(0, 7);
  apiBaseUrl: string = environment.apiUrl;
  payrollApiUrl: string = environment.payrollApiUrl;
  dataLoaded: boolean = false;

  // AG Grid
  rowData: any[] = [];
  private gridApi!: GridApi;
  columnDefs: ColDef[] = [
    { headerName: 'Employee ID', field: 'empCode', minWidth: 130, sortable: true, filter: true },
    { headerName: 'Name', field: 'name', flex: 1, minWidth: 200, sortable: true, filter: true },
    { headerName: 'CID No', field: 'cidNo', minWidth: 150, sortable: true, filter: true },
    { headerName: 'PPF No', field: 'ppfNo', minWidth: 140, sortable: true, filter: true },
    { headerName: 'Basic Pay', field: 'basicPay', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value), cellClass: 'text-right' },
    { headerName: 'Employer Contribution', field: 'employerContribution', minWidth: 170, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value), cellClass: 'text-right' },
    { headerName: 'Employee Contribution', field: 'employeeContribution', minWidth: 170, sortable: true, filter: 'agNumberColumnFilter',
      valueFormatter: (p) => this.formatCurrency(p.value), cellClass: 'text-right' },
    { headerName: 'Total', field: 'total', minWidth: 120, sortable: true, filter: 'agNumberColumnFilter',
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

  // Filter properties from parent component
  private branchId: string = '';
  private departmentId: string = '';
  private year: string = '';
  private month: string = '';
  private searchTerm: string = '';
  private payrolls: PayrollData[] = [];
  private filterSubscription: Subscription;

  // Department order for Excel export
  private departmentOrder = [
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
    // Subscribe to filter changes from parent component
    this.filterSubscription = this.filterService.currentFilters.subscribe(filters => {
      this.applyFilters(filters);
    });
    
    // Load initial data
    this.loadData();
  }
  
  ngOnDestroy(): void {
    // Clean up subscription
    if (this.filterSubscription) {
      this.filterSubscription.unsubscribe();
    }
  }

  // Apply filters from the service
  private applyFilters(filters: any): void {
    // Store filter values locally
    this.branchId = filters.branchId || '';
    this.departmentId = filters.departmentId || '';
    this.year = filters.year || '';
    this.month = filters.month || '';
    this.searchTerm = filters.searchTerm || '';
    this.payrolls = filters.payrolls || [];
    
    // Update selected month based on parent filter
    if (this.year && this.month) {
      const formattedMonth = this.month.padStart(2, '0');
      this.selectedMonth = `${this.year}-${formattedMonth}`;
    }
    
    // If we have filtered payrolls, use them
    if (this.payrolls && this.payrolls.length > 0) {
      this.processPayrollData(this.payrolls);
    } else {
      // Otherwise load from API
      this.loadData();
    }
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchTerm);
    }
  }

  onMonthChange(event: any): void {
    this.selectedMonth = event.target.value;
    const [year, month] = this.selectedMonth.split('-');
    
    // Update the filter service
    this.filterService.updateFilters({
      year: year,
      month: month
    });
  }

  async loadData(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.dataLoaded = true;
    
    try {
      // Extract year and month from selectedMonth (YYYY-MM format)
      const [year, month] = this.selectedMonth.split('-');
      
      // Convert month to the format API expects (remove leading zero)
      const formattedMonth = month.startsWith('0') ? month.substring(1) : month;
      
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
            year: year,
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
        this.loading = false;
        return;
      }
      
      await this.processPayrollData(processedPayrollData);
    } catch (err: any) {
      console.error('Error loading PF data:', err);
      
      if (err.status === 400) {
        this.error = 'Invalid request parameters. Please check the date format.';
      } else if (err.status === 404) {
        this.error = 'API endpoint not found. Please check the server URL.';
      } else if (err.status === 0) {
        this.error = 'Cannot connect to the server. Please check if the API server is running.';
      } else if (err.status === 500) {
        this.error = 'Server error. Please try again later.';
      } else {
        this.error = 'Failed to load PF data. Please try again later.';
      }
      
      this.paymentLetters = [];
    } finally {
      this.loading = false;
    }
  }

  // Process payroll data to create PF records
  private async processPayrollData(payrollData: PayrollData[]): Promise<void> {
    const processedData: PaymentLetter[] = [];
    
    for (const payroll of payrollData) {
      // Apply filters if they exist
      if (this.branchId && payroll.branchId !== this.branchId) continue;
      if (this.departmentId && payroll.deptId !== this.departmentId) continue;
      if (this.searchTerm) {
        const term = this.searchTerm.toLowerCase();
        const matches = 
          payroll.empCode.toLowerCase().includes(term) ||
          payroll.firstName.toLowerCase().includes(term) ||
          payroll.lastName.toLowerCase().includes(term) ||
          (payroll.deptName && payroll.deptName.toLowerCase().includes(term));
        
        if (!matches) continue;
      }
      
      try {
        // Fetch employee details
        const employeeData = await this.http.get<EmployeeData>(
          `${this.apiBaseUrl}/api/v1/employees/${payroll.empId}`
        ).toPromise();
        
        if (employeeData && employeeData.employee) {
          // Calculate PF contributions
          const employerContribution = payroll.gpf || 0;
          const employeeContribution = payroll.gpf || 0;
          const total = employerContribution + employeeContribution;
          
          processedData.push({
            empCode: payroll.empCode,
            name: `${payroll.firstName} ${payroll.middleName || ''} ${payroll.lastName}`.trim().replace(/\s+/g, ' '),
            cidNo: employeeData.employee.cidNumber || 'N/A',
            ppfNo: '', // Keep PPF number blank as requested
            basicPay: payroll.basic || 0,
            employerContribution: employerContribution,
            employeeContribution: employeeContribution,
            total: total,
            empId: payroll.empId,
            deptName: payroll.deptName || 'Unknown'
          });
        } else {
          // Add basic record even if employee details fail
          const employerContribution = payroll.gpf || 0;
          const employeeContribution = payroll.gpf || 0;
          const total = employerContribution + employeeContribution;
          
          processedData.push({
            empCode: payroll.empCode,
            name: `${payroll.firstName} ${payroll.lastName}`.trim(),
            cidNo: 'N/A',
            ppfNo: '', // Keep PPF number blank as requested
            basicPay: payroll.basic || 0,
            employerContribution: employerContribution,
            employeeContribution: employeeContribution,
            total: total,
            empId: payroll.empId,
            deptName: payroll.deptName || 'Unknown'
          });
        }
      } catch (err) {
        console.error(`Error fetching employee data for ${payroll.empId}:`, err);
        // Add basic record even if employee details fail
        const employerContribution = payroll.gpf || 0;
        const employeeContribution = payroll.gpf || 0;
        const total = employerContribution + employeeContribution;
        
        processedData.push({
          empCode: payroll.empCode,
          name: `${payroll.firstName} ${payroll.lastName}`.trim(),
          cidNo: 'N/A',
          ppfNo: '', // Keep PPF number blank as requested
          basicPay: payroll.basic || 0,
          employerContribution: employerContribution,
          employeeContribution: employeeContribution,
          total: total,
          empId: payroll.empId,
          deptName: payroll.deptName || 'Unknown'
        });
      }
    }
    
    this.paymentLetters = processedData;
    this.syncRowData();
  }

  // Calculate total basic pay
  getTotalBasicPay(): number {
    return this.paymentLetters.reduce((sum, letter) => sum + letter.basicPay, 0);
  }

  // Calculate total employer contribution
  getTotalEmployerContribution(): number {
    return this.paymentLetters.reduce((sum, letter) => sum + letter.employerContribution, 0);
  }

  // Calculate total employee contribution
  getTotalEmployeeContribution(): number {
    return this.paymentLetters.reduce((sum, letter) => sum + letter.employeeContribution, 0);
  }

  // Calculate grand total
  getGrandTotal(): number {
    return this.paymentLetters.reduce((sum, letter) => sum + letter.total, 0);
  }

  async exportToExcel(): Promise<void> {
    try {
      if (this.paymentLetters.length === 0) {
        alert('No data to export');
        return;
      }

      // Create a new workbook
      const wb = XLSX.utils.book_new();
      
      // Get month and year from selectedMonth
      const [year, month] = this.selectedMonth.split('-');
      const monthName = this.getMonthName(month);
      
      // Group data by department
      const groupedData = this.groupAndSortByDepartment(this.paymentLetters);
      
      // Create data array for the sheet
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
        this.applyCellStyle(`PF Contribution for the month of ${monthName} ${year}`, 
          { bold: true, align: "center", wrapText: false }),
        ...Array(7).fill(this.applyCellStyle("", {border: false}))
      ]);

      // Empty row
      data.push(Array(8).fill(this.applyCellStyle("", {border: false})));

      let currentRow = data.length;
      let grandTotalBasic = 0;
      let grandTotalEmployerPF = 0;
      let grandTotalEmployeePF = 0;
      let grandTotal = 0;

      // Track merges for headers
      const merges: any[] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: 7 } }
      ];

      // Process each department
      for (const [deptName, deptData] of Object.entries(groupedData)) {
        if (!deptData || deptData.length === 0) continue;

        // Add department header
        const deptRowIndex = data.length;
        data.push([
          this.applyCellStyle(deptName, { bold: true, align: "left", border: false }),
          ...Array(7).fill(this.applyCellStyle("", {border: false}))
        ]);
        
        // Add merge for department header
        merges.push({ s: { r: deptRowIndex, c: 0 }, e: { r: deptRowIndex, c: 7 } });
        currentRow++;

        // Column headers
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
        currentRow++;

        let deptTotalBasic = 0;
        let deptTotalEmployerPF = 0;
        let deptTotalEmployeePF = 0;
        let deptTotal = 0;

        // Process each employee in the department
        for (const letter of deptData) {
          // Add employee data
          data.push([
            this.applyCellStyle(letter.empCode, { border: true }),
            this.applyCellStyle(letter.name, { border: true }),
            this.applyCellStyle(letter.cidNo, { border: true }),
            this.applyCellStyle(letter.ppfNo, { border: true }), // PPF No (blank)
            this.applyCellStyle(letter.basicPay, { border: true }),
            this.applyCellStyle(letter.employerContribution, { border: true }),
            this.applyCellStyle(letter.employeeContribution, { border: true }),
            this.applyCellStyle(letter.total, { border: true })
          ]);
          
          deptTotalBasic += letter.basicPay;
          deptTotalEmployerPF += letter.employerContribution;
          deptTotalEmployeePF += letter.employeeContribution;
          deptTotal += letter.total;
          
          currentRow++;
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

      // Create a worksheet from the data
      const ws = XLSX.utils.aoa_to_sheet(data);
      
      // Apply merges
      ws['!merges'] = merges;
      
      // Set column widths
      ws['!cols'] = [
        { wch: 12 },   // Emp Code
        { wch: 25 },   // Name
        { wch: 20 },   // CID No
        { wch: 15 },   // PPF No
        { wch: 12 },   // Basic Pay
        { wch: 15 },   // Employer PF
        { wch: 15 },   // Employee PF
        { wch: 15 }    // Total
      ];

      // Apply Bhutanese currency formatting to currency columns
      this.applyBhutaneseCurrencyFormatting(ws, [4, 5, 6, 7], currentRow);

      // Add the worksheet to the workbook
      XLSX.utils.book_append_sheet(wb, ws, 'PF Contribution');
      
      // Generate the Excel file
      const fileName = `PF_Contribution_${monthName}_${year}.xlsx`;
      XLSX.writeFile(wb, fileName);
      
    } catch (error) {
      console.error('Error generating Excel file:', error);
      alert('Error generating Excel file. Please try again.');
    }
  }

  // Helper function to get month name
  private getMonthName(month: string): string {
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                      'July', 'August', 'September', 'October', 'November', 'December'];
    return monthNames[parseInt(month) - 1];
  }

  // Helper function to apply cell styling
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

  // Helper function to apply Bhutanese currency formatting
  private applyBhutaneseCurrencyFormatting(ws: any, currencyColumns: number[], rowCount: number): void {
    // Define the Bhutanese currency format
    const bhutaneseFormat = '#,##0.00';
    
    // Apply formatting to specified columns
    currencyColumns.forEach(colIndex => {
      const colLetter = XLSX.utils.encode_col(colIndex);
      
      // Apply formatting to all data rows (skip headers which are usually in rows 1-4)
      for (let row = 5; row <= rowCount + 4; row++) {
        const cellAddress = `${colLetter}${row}`;
        
        if (ws[cellAddress]) {
          // Add custom number format
          ws[cellAddress].z = bhutaneseFormat;
        }
      }
    });
  }

  // Group and sort data by department according to predefined order
  private groupAndSortByDepartment(data: PaymentLetter[]): {[key: string]: PaymentLetter[]} {
    const grouped: {[key: string]: PaymentLetter[]} = {};
    
    // Initialize groups with empty arrays
    for (const dept of this.departmentOrder) {
      grouped[dept] = [];
    }
    
    // Add "Other" category for departments not in the predefined list
    grouped['Other'] = [];
    
    // Group the data
    for (const item of data) {
      const deptName = item.deptName || 'Unknown';
      
      if (this.departmentOrder.includes(deptName)) {
        grouped[deptName].push(item);
      } else {
        grouped['Other'].push(item);
      }
    }
    
    // Remove empty departments
    for (const dept of [...this.departmentOrder, 'Other']) {
      if (grouped[dept].length === 0) {
        delete grouped[dept];
      }
    }
    
    return grouped;
  }

  // AG Grid hooks and helpers
  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridApi.setGridOption('paginationPageSize', 10);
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