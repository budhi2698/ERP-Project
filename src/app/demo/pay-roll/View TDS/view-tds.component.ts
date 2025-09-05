import { Component, OnInit } from '@angular/core';
import { HttpClient, HttpClientModule, HttpParams } from '@angular/common/http';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { environment } from 'src/environments/environment';
import html2pdf from 'html2pdf.js';
import * as XLSX from 'xlsx';

@Component({
  selector: 'app-view-tds',
  standalone: true,
  imports: [CommonModule, HttpClientModule, FormsModule],
  providers: [DecimalPipe],
  templateUrl: './view-tds.component.html',
  styleUrls: ['./view-tds.component.scss']
})
export class TDSComponent implements OnInit {
  employeeDetails: any = {};
  salaryData: any[] = [];

  startYear!: number;
  startMonth!: string;
  endYear!: number;
  endMonth!: string;

  years: number[] = [];
  months = [
    { value: '01', name: 'January' }, { value: '02', name: 'February' }, { value: '03', name: 'March' },
    { value: '04', name: 'April' }, { value: '05', name: 'May' }, { value: '06', name: 'June' },
    { value: '07', name: 'July' }, { value: '08', name: 'August' }, { value: '09', name: 'September' },
    { value: '10', name: 'October' }, { value: '11', name: 'November' }, { value: '12', name: 'December' }
  ];
  totalbasic = 0;
  totalgrossSalary = 0;
  totalAllowance = 0;
  totalnetSalary = 0;
  totalTds = 0;
  totalGpf = 0;
  totalGis = 0;
  totalLwp = 0;

  constructor(private route: ActivatedRoute, private http: HttpClient,private decimalPipe: DecimalPipe) { }

  formatDecimal(value: number | string | null | undefined): string {
    if (value === null || value === undefined) return '0';
    const num = typeof value === 'string' ? parseFloat(value) : value;
    if (isNaN(num)) return '0';
    
    // Format to 3 decimal places and remove trailing zeros
    const formatted = this.decimalPipe.transform(num, '1.3-3') || '0';
    return formatted.replace(/\.?0+$/, '');
  }
  ngOnInit(): void {
    const empId = this.route.snapshot.paramMap.get('empId');
    const queryParams = this.route.snapshot.queryParamMap;

    if (!empId) {
      console.error('❌ empId is missing in route params!');
      return;
    }

    const passedYear = queryParams.get('year');
    const passedMonth = queryParams.get('month');
    const today = new Date();

    this.startYear = this.endYear = passedYear ? parseInt(passedYear) : today.getFullYear();
    this.startMonth = this.endMonth = passedMonth || (today.getMonth() + 1).toString().padStart(2, '0');

    const currentYear = today.getFullYear();
    for (let y = currentYear - 5; y <= currentYear + 5; y++) {
      this.years.push(y);
    }

    this.loadSalaryRange(empId);
    this.loadEmployeeSalary(empId);
  }

  loadEmployeeSalary(empId: string) {
    const params = new HttpParams()
      .set('empId', empId)
      .set('year', this.endYear.toString())
      .set('month', this.endMonth);

    const url = `${environment.payrollApiUrl}/api/payRoll/viewEachEmployeePayroll`;

    this.http.get<any>(url, { params }).subscribe({
      next: (res) => {
        this.employeeDetails = res;
      },
      error: (err) => {
        console.error('❌ Error loading fallback month data:', err);
      }
    });
  }

  loadSalaryRange(empId: string) {
    const url = `${environment.payrollApiUrl}/api/payRoll/pay-summary/range/${empId}`;
    const params = new HttpParams()
      .set('startYear', this.startYear.toString())
      .set('startMonth', this.startMonth)
      .set('endYear', this.endYear.toString())
      .set('endMonth', this.endMonth);

    this.http.get<any[]>(url, { params }).subscribe({
      next: (res) => {
        this.salaryData = res || [];
        this.calculateTotals();
      },
      error: (err) => {
        console.error('❌ Error loading salary range:', err);
      }
    });
  }

  getMonthName(monthValue: string): string {
    const found = this.months.find(m => m.value === monthValue);
    return found ? found.name : monthValue;
  }

  // Extract year and month from salaryMonth (format: "YYYY-MM")
  getRevenueDate(salaryMonth: string): string {
    if (!salaryMonth) return '';
    
    const [year, month] = salaryMonth.split('-');
    if (!year || !month) return '';
    
    // Return date as the last day of the month
    return `${year}-${month}`;
  }

  calculateTotals() {
    if (this.salaryData.length > 0) {
      this.totalbasic = this.salaryData.reduce((sum, item) => sum + (item.basic || 0), 0);
      this.totalgrossSalary = this.salaryData.reduce((sum, item) => sum + (item.grossSalary || 0), 0);
      this.totalAllowance = this.salaryData.reduce((sum, item) => sum + (item.allowance || 0), 0);
      this.totalnetSalary = this.salaryData.reduce((sum, item) => sum + ((item.netSalary || 0)), 0);
      this.totalTds = this.salaryData.reduce((sum, item) => sum + (item.tds || 0), 0);
      this.totalGpf = this.salaryData.reduce((sum, item) => sum + (item.gpf || 0), 0);
      this.totalGis = this.salaryData.reduce((sum, item) => sum + (item.gis || 0), 0);
      this.totalLwp = this.salaryData.reduce((sum, item) => sum + (item.lwp || 0), 0);
    } else {
      this.totalbasic = this.employeeDetails?.basic || 0;
      this.totalgrossSalary = this.employeeDetails?.grossSalary || 0;
      this.totalAllowance = this.employeeDetails?.allowance || 0;
      this.totalnetSalary = (this.employeeDetails?.netSalary || 0);
      this.totalTds = this.employeeDetails?.tds || 0;
      this.totalGpf = this.employeeDetails?.gpf || 0;
      this.totalGis = this.employeeDetails?.gis || 0;
      this.totalLwp = this.employeeDetails?.lwp || 0;
    }
  }

  onRangeChange() {
    const empId = this.route.snapshot.paramMap.get('empId');
    if (empId) {
      this.loadSalaryRange(empId);
      this.loadEmployeeSalary(empId);
    }
  }

  exportToPDF() {
    const element = document.getElementById('pdfContent');
    if (!element) return;

    const opt = {
      margin: 0.3,
      Colors: true,
      filename: 'TDS_Certificate.pdf',
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        scrollY: 0
      },
      jsPDF: {
        unit: 'pt',
        format: 'a4',
        orientation: 'landscape'
      },
      pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
    };

    html2pdf().set(opt).from(element).save();
  }

  exportToExcel() {
  // Prepare data for Excel export
  const excelData = [];
  
  // Add header
  excelData.push(['TDS Certificate for Income from Salary for the Income Year ' + this.endYear]);
  excelData.push(['']);
  
  // Add employee details
  excelData.push(['Name of the Employee:', this.employeeDetails?.firstName + ' ' + 
    (this.employeeDetails?.middleName || '') + ' ' + this.employeeDetails?.lastName]);
  excelData.push(['Tax payer Number:', this.employeeDetails?.empCode]);
  excelData.push(['Name of the Employer:', this.employeeDetails?.orgName]);
  excelData.push(['']);
  
  // Add table headers
  excelData.push([
    'Sl.No.', 'Month', 'Basic Salary', 'Allowance', 'Benefits', 'Others', 
    'Gross Salary', 'TDS', 'GPF', 'GIS', 'Revenue Rt. No.', 'Revenue Rt. Date', 
    'Challan No.', 'Challan Date', 'Remarks'
  ]);
  
  // Add salary data
  if (this.salaryData.length > 0) {
    this.salaryData.forEach((item, index) => {
      excelData.push([
        index + 1,
        item.salaryMonth,
        item.basic || 0, // Keep as number for Excel formatting
        item.allowance || 0,
        0,
        0,
        item.grossSalary || 0,
        item.tds || 0,
        item.gpf || 0,
        item.gis || 0,
        item.revenueRtNumber || '',
        this.getRevenueDate(item.salaryMonth),
        '', // Challan No.
        '', // Challan Date
        ''  // Remarks
      ]);
    });
  } else {
    excelData.push([
      1,
      this.employeeDetails?.salaryMonth,
      this.employeeDetails?.basicPay || 0,
      this.employeeDetails?.allowance || 0,
      0,
      0,
      (this.employeeDetails?.basicPay || 0) + (this.employeeDetails?.allowance || 0),
      this.employeeDetails?.tds || 0,
      this.employeeDetails?.gpf || 0,
      this.employeeDetails?.gis || 0,
      this.employeeDetails?.revenueRtNumber || '',
      this.getRevenueDate(this.employeeDetails?.salaryMonth),
      '', // Challan No.
      '', // Challan Date
      ''  // Remarks
    ]);
  }
  
  // Add totals row
  excelData.push([
    '',
    'Total',
    this.totalbasic,
    this.totalAllowance,
    0,
    0,
    this.totalgrossSalary,
    this.totalTds,
    this.totalGpf,
    this.totalGis,
    '',
    '',
    '',
    '',
    ''
  ]);
  
  // Add additional sections
  excelData.push(['']);
  excelData.push(['Arrears', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
  excelData.push(['Bonus', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
  excelData.push(['Leave Encashment', '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
  excelData.push(['Total', this.totalbasic, '', '', '', this.totalgrossSalary, 
    this.totalTds, '', '', '', '', '', '', '', '']);
  
  // Add instructions
  excelData.push(['']);
  excelData.push(['Instructions:']);
  excelData.push(['1', 'All details must be complete and correct.']);
  excelData.push(['2', 'Challan No. & Challan Date columns are to be filled in only those employers which have been alloted Royal Government Revenue (RGR) Accounts.']);
  excelData.push(['3', 'More than one entry can be made in a month if there are allowance such as Leave Encashment, Bonus, Sitting Fees, Board Fees, etc. paid during that month.']);
  excelData.push(['4', 'The information provided in this form will be used for tax purpose, either refund or adjustment, only for the employee mentioned above.']);
  excelData.push(['5', 'A copy of this certificate is to be given to all the employees from whom TDS on salary has been deducted and deposited with the RRCO or into a RGR Account.']);
  
  // Create worksheet
  const ws: XLSX.WorkSheet = XLSX.utils.aoa_to_sheet(excelData);
  
  // Define number format for currency columns
  const numberFormat = '#,##0.000';
  
  // Define range for the main table (headers + data + totals)
  const tableRange = { 
    s: { r: 6, c: 0 }, // Start at row 7 (0-indexed), column A
    e: { r: 6 + (this.salaryData.length > 0 ? this.salaryData.length : 1) + 1, c: 14 } // End after totals row
  };
  
  // Apply number formatting to currency columns (C-J)
  for (let r = tableRange.s.r + 1; r <= tableRange.e.r; r++) {
    for (let c = 2; c <= 9; c++) { // Columns C to J (2-9)
      const cellRef = XLSX.utils.encode_cell({ r, c });
      if (ws[cellRef] && ws[cellRef].v !== undefined && ws[cellRef].v !== null) {
        ws[cellRef].z = numberFormat;
      }
    }
  }
  
  // Apply borders to the table
  const borderStyle = {
    top: { style: 'thin' },
    bottom: { style: 'thin' },
    left: { style: 'thin' },
    right: { style: 'thin' }
  };
  
  // Apply borders to all cells in the table range
  for (let r = tableRange.s.r; r <= tableRange.e.r; r++) {
    for (let c = tableRange.s.c; c <= tableRange.e.c; c++) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      if (!ws[cellRef]) ws[cellRef] = { t: 's', v: '' }; // Create empty cell if needed
      if (!ws[cellRef].s) ws[cellRef].s = {}; // Create style object if needed
      ws[cellRef].s.border = borderStyle;
    }
  }
  
  // Style header row
  for (let c = tableRange.s.c; c <= tableRange.e.c; c++) {
    const cellRef = XLSX.utils.encode_cell({ r: tableRange.s.r, c });
    if (ws[cellRef]) {
      if (!ws[cellRef].s) ws[cellRef].s = {};
      ws[cellRef].s.font = { bold: true };
      ws[cellRef].s.fill = { fgColor: { rgb: "E0E0E0" } }; // Light gray background
    }
  }
  
  // Style totals row
  const totalsRow = tableRange.e.r;
  for (let c = tableRange.s.c; c <= tableRange.e.c; c++) {
    const cellRef = XLSX.utils.encode_cell({ r: totalsRow, c });
    if (ws[cellRef]) {
      if (!ws[cellRef].s) ws[cellRef].s = {};
      ws[cellRef].s.font = { bold: true };
    }
  }
  
  // Set column widths
  const colWidths = [
    { wch: 6 },  // Sl.No
    { wch: 12 }, // Month
    { wch: 12 }, // Basic Salary
    { wch: 12 }, // Allowance
    { wch: 10 }, // Benefits
    { wch: 10 }, // Others
    { wch: 12 }, // Gross Salary
    { wch: 10 }, // TDS
    { wch: 10 }, // GPF
    { wch: 10 }, // GIS
    { wch: 15 }, // Revenue Rt. No.
    { wch: 15 }, // Revenue Rt. Date
    { wch: 12 }, // Challan No.
    { wch: 12 }, // Challan Date
    { wch: 15 }  // Remarks
  ];
  
  ws['!cols'] = colWidths;
  
  // Create workbook
  const wb: XLSX.WorkBook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'TDS Certificate');
  
  // Save to file
  XLSX.writeFile(wb, 'TDS_Certificate.xlsx');
}
}