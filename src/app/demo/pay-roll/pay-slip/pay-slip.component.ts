import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { environment } from 'src/environments/environment';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';

@Component({
  selector: 'app-pay-slip',
  templateUrl: './pay-slip.component.html',
  styleUrls: ['./pay-slip.component.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule]
})
export class PaySlipComponent implements OnInit {
  // Employee information
  orgName: string = '';
  lastName: string = '';
  firstName: string = '';
  middleName: string = '';
  empId: string = '';
  empCode: string = '';
  designation: string = '';
  department: string = '';
  cid: string = '';
  nationality: string = '';
  gender: string = '';
  hireDate: string = '';
  
  // Salary information
  netSalary: number = 0;
  salaryMonth: string = '';
  grossSalary: number = 0;
  allowance: number = 0;
  benefits: number = 0;
  incentives: number = 0;
  overtime: number = 0;
  basicSalary: number = 0;
  
  // Deductions
  totalDeductions: number = 0;
  taxDeducted: number = 0;
  statutoryContributions: number = 0;
  otherDeduction: number = 0;
  gpf: number = 0;
  lwp: number = 0;
  gis: number = 0;
  tds: number = 0;
  
  // Payment information
  paymentStatus: string = '';
  paymentReference: string = '';
  paymentDate: string = new Date().toISOString();
  
  generatedDate: Date = new Date();
  isLoading: boolean = true;
  errorMessage: string = '';
  salaryGenerated: boolean = false;

  // Store IDs for fetching department and designation
  private deptId: string = '';
  private positionId: string = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient
  ) { }

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      console.log('Route parameters:', params);
      
      const empId = params.get('empId');
      
      // Validate employee ID
      if (!empId || empId === 'undefined' || empId === 'null') {
        this.errorMessage = 'Invalid employee ID provided.';
        this.isLoading = false;
        console.error('Invalid employee ID:', empId);
        return;
      }
      
      const year = this.route.snapshot.queryParamMap.get('year');
      const month = this.route.snapshot.queryParamMap.get('month');
      
      console.log('Query parameters - year:', year, 'month:', month);
      
      this.empId = empId;
      this.fetchEmployeeData(empId, year, month);
    });
  }

  fetchEmployeeData(empId: string, year: string, month: string): void {
    this.isLoading = true;
    this.errorMessage = '';
    
    // Fetch employee details first to get department and position IDs
    const employeeApiUrl = `${environment.apiUrl}/api/v1/employees/${empId}`;
    console.log('Fetching employee from:', employeeApiUrl);
    
    this.http.get<any>(employeeApiUrl).pipe(
      catchError(err => {
        console.error('Error fetching employee data:', err);
        console.error('Error details:', err.message, err.status, err.url);
        this.errorMessage = 'Failed to load employee details.';
        this.isLoading = false;
        return of(null);
      })
    ).subscribe({
      next: (employeeData) => {
        if (!employeeData) return;
        
        console.log('Employee data received:', employeeData);
        
        // Extract department and position IDs - check both deptId and dept_id
        if (employeeData.employee) {
          // Try both possible field names
          this.deptId = employeeData.employee.deptId || employeeData.employee.dept_id || '';
          this.positionId = employeeData.employee.positionId || '';
          
          console.log('Extracted IDs - Dept:', this.deptId, 'Position:', this.positionId);
          
          if (!this.deptId) {
            console.error('No department ID found in employee data');
          }
          
          // Now fetch payroll data and additional info
          this.fetchPayrollData(empId, year, month);
        } else {
          console.error('Employee data structure is unexpected:', employeeData);
          this.errorMessage = 'Employee data is incomplete.';
          this.isLoading = false;
        }
      }
    });
  }

  fetchPayrollData(empId: string, year: string, month: string): void {
    // Use current year/month if not provided
    const currentDate = new Date();
    const queryYear = year || currentDate.getFullYear().toString();
    const queryMonth = month || (currentDate.getMonth() + 1).toString().padStart(2, '0');
    
    console.log('Fetching payroll for:', { empId, year: queryYear, month: queryMonth });

    // Correct URL construction - empId should be a query parameter, not path parameter
    const payrollApiUrl = `${environment.payrollApiUrl}/api/payRoll/viewEachEmployeePayroll`;
    console.log('Full payroll API URL:', payrollApiUrl);
    
    // Add ALL parameters as query parameters
    const params = new HttpParams()
      .set('empId', empId)  // Add empId as query parameter
      .set('year', queryYear)
      .set('month', queryMonth);

    // Prepare API calls for department and designation
    const departmentUrl = `${environment.apiUrl}/api/v1/departments/${this.deptId}`;
    console.log('Department API URL:', departmentUrl);
    
    const designationUrl = `${environment.apiUrl}/api/v1/job-positions/${this.positionId}`;
    console.log('Designation API URL:', designationUrl);
    
    const departmentCall = this.deptId ? 
      this.http.get<any>(departmentUrl).pipe(
        catchError(err => {
          console.error('Error fetching department:', err);
          console.error('Department error details:', err.message, err.status, err.url);
          return of({error: true, message: err.message});
        })
      ) : of({error: true, message: 'No department ID'});
      
    const designationCall = this.positionId ? 
      this.http.get<any>(designationUrl).pipe(
        catchError(err => {
          console.error('Error fetching designation:', err);
          console.error('Designation error details:', err.message, err.status, err.url);
          return of({error: true, message: err.message});
        })
      ) : of({error: true, message: 'No position ID'});

    // Use forkJoin to fetch payroll data, department, and designation in parallel
    forkJoin({
      payroll: this.http.get<any>(payrollApiUrl, { params }).pipe(
        catchError(err => {
          console.error('Error fetching payroll:', err);
          console.error('Payroll error details:', err.message, err.status, err.url);
          if (err.status === 404) {
            this.errorMessage = `No payroll data found for employee ${empId} for ${this.formatMonthYear(queryYear + '-' + queryMonth)}.`;
          } else if (err.status === 500) {
            this.errorMessage = 'Server error occurred while fetching payroll data.';
          } else {
            this.errorMessage = 'Failed to load payroll data. Please try again.';
          }
          return of(null);
        })
      ),
      department: departmentCall,
      designation: designationCall
    }).subscribe({
      next: (results) => {
        console.log('All API results received:', results);
        
        // Process payroll data if available
        if (results.payroll) {
          this.processPayrollData(results.payroll);
        }
        
        // Set department name if available - Enhanced debugging
        if (results.department && !results.department.error) {
          console.log('Department API full response:', JSON.stringify(results.department, null, 2));
          
          // Try multiple approaches to extract department name
          let deptName = null;
          
          // Approach 1: data array (from your provided structure)
          if (results.department.data && Array.isArray(results.department.data) && results.department.data.length > 0) {
            deptName = results.department.data[0].dept_name;
            console.log('Approach 1 - data array:', deptName);
          }
          
          // Approach 2: direct property
          if (!deptName && results.department.dept_name) {
            deptName = results.department.dept_name;
            console.log('Approach 2 - direct property:', deptName);
          }
          
          // Approach 3: check if it's an array directly
          if (!deptName && Array.isArray(results.department) && results.department.length > 0) {
            deptName = results.department[0].dept_name;
            console.log('Approach 3 - direct array:', deptName);
          }
          
          // Approach 4: check for name property
          if (!deptName && results.department.name) {
            deptName = results.department.name;
            console.log('Approach 4 - name property:', deptName);
          }
          
          if (deptName) {
            this.department = deptName;
            console.log('Department successfully set to:', this.department);
          } else {
            console.warn('Could not extract department name from response:', results.department);
            // Try fallback approach
            this.fetchDepartmentFallback();
          }
        } else if (results.department && results.department.error) {
          console.warn('Department API call failed:', results.department.message);
          // Try fallback approach
          this.fetchDepartmentFallback();
        } else {
          console.warn('No department data received');
          // Try fallback approach
          this.fetchDepartmentFallback();
        }
        
        // Set designation if available
        if (results.designation && !results.designation.error) {
          console.log('Designation API response:', results.designation);
          
          // Handle different possible response structures
          if (results.designation.positionName) {
            this.designation = results.designation.positionName;
          } else if (results.designation.name) {
            this.designation = results.designation.name;
          } else if (Array.isArray(results.designation) && results.designation.length > 0) {
            this.designation = results.designation[0].positionName || results.designation[0].name || '';
          }
          console.log('Designation set to:', this.designation);
        } else if (results.designation && results.designation.error) {
          console.warn('Designation API call failed:', results.designation.message);
        }
        
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error in forkJoin:', err);
        this.errorMessage = 'Failed to load data. Please try again.';
        this.isLoading = false;
      }
    });
  }

  // Fallback method to fetch all departments and find the matching one
  fetchDepartmentFallback(): void {
    if (!this.deptId) {
      console.warn('No department ID available for fallback');
      return;
    }
    
    const fallbackUrl = `${environment.apiUrl}/api/v1/departments`;
    console.log('Trying fallback department API:', fallbackUrl);
    
    this.http.get<any>(fallbackUrl).pipe(
      catchError(err => {
        console.error('Error in fallback department fetch:', err);
        return of(null);
      })
    ).subscribe({
      next: (departmentsData) => {
        if (departmentsData) {
          console.log('Fallback departments data:', departmentsData);
          
          // Try to find the department by ID in the list
          let foundDept = null;
          
          // Check if data is in data array
          if (departmentsData.data && Array.isArray(departmentsData.data)) {
            foundDept = departmentsData.data.find((dept: any) => 
              dept.dept_id === this.deptId || dept.id === this.deptId
            );
          } 
          // Check if data is direct array
          else if (Array.isArray(departmentsData)) {
            foundDept = departmentsData.find((dept: any) => 
              dept.dept_id === this.deptId || dept.id === this.deptId
            );
          }
          
          if (foundDept) {
            this.department = foundDept.dept_name || foundDept.name || '';
            console.log('Department found via fallback:', this.department);
          } else {
            console.warn('Department not found in fallback data with ID:', this.deptId);
          }
        }
      }
    });
  }

  processPayrollData(data: any): void {
    // Check if data is valid
    if (!data || (Array.isArray(data) && data.length === 0)) {
      this.errorMessage = 'No payroll data found for this employee and period.';
      this.isLoading = false;
      return;
    }

    // Handle case where data might be an array (take first element)
    const payrollData = Array.isArray(data) ? data[0] : data;

    // Check if the response contains actual data or just a message
    if (payrollData.message && !payrollData.empId) {
      this.errorMessage = payrollData.message || 'No payroll data available.';
      this.isLoading = false;
      return;
    }

    console.log('Processing payroll data:', payrollData);
    // Map the API response fields to component properties
    this.orgName = payrollData.orgName || payrollData.organizationName || '';
    this.lastName = payrollData.lastName || '';
    this.firstName = payrollData.firstName || '';
    this.middleName = payrollData.middleName || '';
    this.empCode = payrollData.empCode || payrollData.employeeCode || '';
    this.cid = payrollData.cidNumber || payrollData.cid || '';
    this.nationality = payrollData.nationality || '';
    this.gender = payrollData.gender || '';
    this.hireDate = payrollData.hireDate || payrollData.dateOfJoining || '';
    
    // Salary information
    this.netSalary = payrollData.netSalary || 0;
    this.salaryMonth = payrollData.salaryMonth || '';
    this.grossSalary = payrollData.grossSalary || 0;
    this.allowance = payrollData.allowance || 0;
    this.benefits = payrollData.benefits || 0;
    this.basicSalary = payrollData.basic || payrollData.basicSalary || 0;
    
    // Deductions
    this.totalDeductions = payrollData.totalDeductions || 0;
    this.taxDeducted = payrollData.taxDeducted || 0;
    this.statutoryContributions = payrollData.statutoryContributions || 0;
    this.otherDeduction = payrollData.otherDeduction || 0;
    this.gpf = payrollData.gpf || 0;
    this.lwp = payrollData.lwp || 0;
    this.gis = payrollData.gis || 0;
    this.tds = payrollData.tds || 0;
    
    // Additional fields that might be in the response
    this.incentives = payrollData.incentives || 0;
    this.overtime = payrollData.overtime || 0;
    
    // Payment information
    this.paymentStatus = payrollData.paymentStatus || 'Pending';
    this.paymentReference = payrollData.paymentReference || '';
    
    // Set payment date to end of salary month if available
    if (this.salaryMonth) {
      try {
        const [year, month] = this.salaryMonth.split('-');
        this.paymentDate = new Date(parseInt(year), parseInt(month), 0).toISOString();
      } catch (error) {
        this.paymentDate = new Date().toISOString();
      }
    }

    console.log('Processed data:', {
      orgName: this.orgName,
      employee: `${this.firstName} ${this.lastName}`,
      netSalary: this.netSalary,
      salaryMonth: this.salaryMonth
    });
  }

  // Auto generate salary function
  autoGenerateSalary(): void {
    this.isLoading = true;
    this.errorMessage = '';
    
    const currentDate = new Date();
    const year = currentDate.getFullYear().toString();
    const month = (currentDate.getMonth() + 1).toString().padStart(2, '0');
    
    const generateSalaryUrl = `${environment.payrollApiUrl}/api/payRoll/generateSalary`;
    const params = new HttpParams()
      .set('empId', this.empId)
      .set('year', year)
      .set('month', month);

    this.http.post<any>(generateSalaryUrl, {}, { params }).subscribe({
      next: (response) => {
        console.log('Salary generated successfully:', response);
        this.salaryGenerated = true;
        
        // Refresh the payroll data
        this.fetchPayrollData(this.empId, year, month);
      },
      error: (err: HttpErrorResponse) => {
        console.error('Error generating salary:', err);
        
        if (err.status === 400) {
          this.errorMessage = 'Salary for this period has already been generated.';
        } else if (err.status === 500) {
          this.errorMessage = 'Server error occurred while generating salary.';
        } else {
          this.errorMessage = 'Failed to generate salary. Please try again.';
        }
        
        this.isLoading = false;
      }
    });
  }

  // Convert number to words function
  convertNumberToWords(amount: number): string {
    if (amount === 0) return 'Zero';
    
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    
    // Handle decimal part (paise)
    const decimalPart = Math.round((amount % 1) * 100);
    let wholePart = Math.floor(amount);
    
    let words = '';
    
    // Convert whole number part
    if (wholePart > 0) {
      if (wholePart >= 10000000) {
        words += this.convertNumberToWords(Math.floor(wholePart / 10000000)) + ' Crore ';
        wholePart %= 10000000;
      }
      
      if (wholePart >= 100000) {
        words += this.convertNumberToWords(Math.floor(wholePart / 100000)) + ' Lakh ';
        wholePart %= 100000;
      }
      
      if (wholePart >= 1000) {
        words += this.convertNumberToWords(Math.floor(wholePart / 1000)) + ' Thousand ';
        wholePart %= 1000;
      }
      
      if (wholePart >= 100) {
        words += this.convertNumberToWords(Math.floor(wholePart / 100)) + ' Hundred ';
        wholePart %= 100;
      }
      
      if (wholePart > 0) {
        if (words !== '') words += 'and ';
        
        if (wholePart < 10) {
          words += ones[wholePart];
        } else if (wholePart < 20) {
          words += teens[wholePart - 10];
        } else {
          words += tens[Math.floor(wholePart / 10)];
          if (wholePart % 10 > 0) {
            words += ' ' + ones[wholePart % 10];
          }
        }
      }
    } else {
      words = 'Zero';
    }
    
    // Handle decimal part
    if (decimalPart > 0) {
      words += ' and ';
      if (decimalPart < 10) {
        words += ones[decimalPart] + ' Paise';
      } else if (decimalPart < 20) {
        words += teens[decimalPart - 10] + ' Paise';
      } else {
        words += tens[Math.floor(decimalPart / 10)];
        if (decimalPart % 10 > 0) {
          words += ' ' + ones[decimalPart % 10] + ' Paise';
        } else {
          words += ' Paise';
        }
      }
    }
    
    return words.trim();
  }

  formatCurrency(amount: number): string {
    return amount.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  formatMonthYear(monthYear: string): string {
    if (!monthYear) return 'N/A';
    
    try {
      const [year, month] = monthYear.split('-');
      const monthNames = ["January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
      ];
      return `${monthNames[parseInt(month) - 1]} ${year}`;
    } catch (error) {
      return monthYear;
    }
  }

  formatDate(dateString: string): string {
    if (!dateString) return 'N/A';
    
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch (error) {
      return dateString;
    }
  }

  goBack(): void {
    this.router.navigate(['/pay-roll']);
  }
  
  retry(): void {
    this.ngOnInit();
  }
  
  printPayslip(): void {
    window.print();
  }
}