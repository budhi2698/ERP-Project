import { Component, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { LeaveService, Employee } from '../../../services/leave.service';
import { DepartmentService, Branch, Department } from '../../../services/department.service';
import { AuthService } from '../../../core/services/auth.service';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community';


@Component({
  selector: 'app-leave-allocation',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AgGridModule
  ],
  templateUrl: './leave-allocation.component.html',
  styleUrls: ['./leave-allocation.component.scss']
})
export class LeaveAllocationComponent implements OnInit {
  employees: Employee[] = [];
  filteredEmployees: Employee[] = [];
  loading = true;
  error: string | null = null;
  searchQuery = '';
  private _searchQuery = '';  // Private backing field for search query
  
  // Filter properties
  branches: Branch[] = [];
  departments: Department[] = [];
  organizations: { org_id: string; org_name: string }[] = [];
  selectedBranch: string = '';
  selectedDepartment: string = '';
  
  // Filter properties
  
  // Pagination
  currentPage = 1;
  itemsPerPage = 10;

  isAdmin = false;
  currentUser: any;

  // AG Grid properties
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  
  rowData: Employee[] = [];
  columnDefs: ColDef[] = [];

  defaultColDef: ColDef = {
    resizable: true,
    sortable: true,
    filter: true
  };

  gridOptions = {
    pagination: true,
    paginationPageSize: 10,
    domLayout: 'autoHeight',
    suppressRowClickSelection: true,
    rowSelection: 'single',
    animateRows: true,
    onCellClicked: (event: any) => this.onCellClicked(event)
  };

  constructor(
    private leaveService: LeaveService,
    private departmentService: DepartmentService,
    private router: Router,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.initializeColumnDefs();
    this.currentUser = this.authService.currentUserValue;
    this.isAdmin = this.authService.isAdmin() || this.authService.isCTO();
    
    if (this.isAdmin) {
      // For admins, load all employees and filters
      this.loadBranches();
      this.loadDepartments();
      this.loadOrganizations();
      this.loadEmployees();
    } else {
      // For regular employees, redirect to their own allocation details
      if (this.currentUser?.empId) {
        this.router.navigate(['/leave-allocation-details', this.currentUser.empId]);
      } else {
        this.error = 'Unable to determine employee information';
        this.loading = false;
      }
    }
  }

  loadBranches(): void {
    this.departmentService.getBranches().subscribe({
      next: (branches) => {
        this.branches = branches;
      },
      error: (err) => {
        console.error('Error loading branches:', err);
      }
    });
  }

  loadDepartments(): void {
    this.departmentService.getDepartments().subscribe({
      next: (response) => {
        this.departments = response.data;
      },
      error: (err) => {
        console.error('Error loading departments:', err);
      }
    });
  }
  

  onFilterChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  applyFilters(): void {
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchQuery);
    }
  }
  
  getBranchName(branchId: string): string {
    if (!branchId) return 'N/A';
    const branch = this.branches.find(b => b.branchId === branchId);
    return branch ? branch.branchName : 'N/A';
  }
  
  getDepartmentName(deptId: string): string {
    if (!deptId) return 'N/A';
    const dept = this.departments.find(d => d.dept_id === deptId);
    return dept ? dept.dept_name : 'N/A';
  }

  loadOrganizations(): void {
    this.departmentService.getOrganizations().subscribe({
      next: (response: any) => {
        try {
          // Try to parse the response if it's a string
          const data = typeof response === 'string' ? JSON.parse(response) : response;
          
          // Handle different response formats
          if (Array.isArray(data)) {
            this.organizations = data;
          } else if (data && Array.isArray(data.data)) {
            this.organizations = data.data;
          } else if (data && data.org_id) { // Single organization
            this.organizations = [data];
          } else {
            console.warn('Unexpected organizations response format:', data);
          }
        } catch (e) {
          console.error('Error parsing organizations response:', e);
        }
      },
      error: (err) => {
        console.error('Error loading organizations:', err);
      }
    });
  }

  getOrganizationName(orgId: string): string {
    if (!orgId) return 'N/A';
    const org = this.organizations.find(o => o.org_id === orgId);
    return org ? org.org_name : 'N/A';
  }

  private processEmployeeData(employeeData: any[], organizations: any[] = []) {
    // Create a map of organization ID to organization data
    const orgMap = new Map<string, any>();
    organizations.forEach(org => {
      if (org) {
        orgMap.set(org.orgId, org);
      }
    });

    // Process the employee data with organization information
    this.employees = employeeData.map(emp => ({
      ...emp,
      organization: emp.details?.orgId ? orgMap.get(emp.details.orgId) : null
    }));

    this.filteredEmployees = [...this.employees];
    this.loading = false;
  }

  loadEmployees() {
    this.loading = true;
    this.error = null;

    this.leaveService.getAllEmployees().subscribe({
      next: (employees: any[]) => {
        // Process the employee data
        const employeeData = employees.map(emp => ({
          ...emp,
          details: {
            ...emp,
            orgId: emp.organizationId || null,
            branchId: emp.branchId,
            deptId: emp.departmentId
          }
        }));

        // Get unique organization IDs
        const orgIds = new Set<string>();
        employeeData.forEach(emp => {
          if (emp.details?.orgId) {
            orgIds.add(emp.details.orgId);
          }
        });

        // If no organizations, process with empty organizations
        if (orgIds.size === 0) {
          this.employees = employeeData.map(emp => ({
            ...emp,
            organization: null,
            branchName: this.getBranchName(emp.details?.branchId),
            departmentName: this.getDepartmentName(emp.details?.deptId),
            organizationName: 'N/A'
          }));
          this.rowData = [...this.employees]; // Set rowData for AG Grid
          this.loading = false;
          return;
        }

        // Fetch all unique organizations
        const orgRequests = Array.from(orgIds).map(orgId => 
          this.departmentService.getOrganizationById(orgId).pipe(
            catchError(err => {
              console.error(`Error fetching organization ${orgId}:`, err);
              return of(null);
            })
          )
        );

        forkJoin(orgRequests).subscribe({
          next: (orgResponses) => {
            // Create a map of organization ID to organization data
            const orgMap = new Map<string, any>();
            orgResponses.forEach(org => {
              if (org) {
                orgMap.set(org.orgId, org);
              }
            });

            // Map employees with their organization data
            this.employees = employeeData.map(emp => {
              const org = emp.details?.orgId ? orgMap.get(emp.details.orgId) : null;
              return {
                ...emp,
                organization: org,
                branchName: this.getBranchName(emp.details?.branchId),
                departmentName: this.getDepartmentName(emp.details?.deptId),
                organizationName: org?.orgName || 'N/A'
              };
            });

            this.rowData = [...this.employees]; // Set rowData for AG Grid
            this.loading = false;
          },
          error: (err) => {
            console.error('Error loading organizations:', err);
            this.error = 'Failed to load organization details. Some information may be incomplete.';
            this.employees = employeeData;
            this.rowData = [...this.employees]; // Set rowData for AG Grid
            this.loading = false;
          }
        });
      },
      error: (err) => {
        console.error('Error loading employees:', err);
        this.error = 'Failed to load employees. Please try again later.';
        this.employees = [];
        this.rowData = []; // Set rowData for AG Grid
        this.loading = false;
      }
    });
  }

  getFullName(employee: Employee): string {
    if (employee.middleName) {
      return `${employee.firstName} ${employee.middleName} ${employee.lastName}`.trim();
    }
    return `${employee.firstName} ${employee.lastName}`.trim();
  }

  onSearchChange(): void {
    // Apply quick filter to AG Grid
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchQuery);
    }
  }

  // Filter employees based on search and selected filters
  updateFilteredEmployees(): void {
    // AG Grid handles filtering internally, so we just set the quick filter.
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchQuery);
    }
  }
  
  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    // The rowData is already set in loadEmployees, so we don't need to set it here again.
    // Also apply initial filters if any, in case loadEmployees completed before gridReady.
    this.applyFilters();
  }
  
  onCellClicked(event: any): void {
    const target = event.event.target as HTMLElement;
    const actionButton = target.closest('.action-buttons button');

    if (actionButton) {
      const action = actionButton.getAttribute('data-action');
      const empId = actionButton.getAttribute('data-id');
      
      if (action === 'view' && empId) {
        // Find the full employee object from the rowData based on empId
        const employee = this.rowData.find(e => e.empId === empId);
        if (employee) {
          this.viewEmployeeDetails(employee);
        }
      }
    }
  }

  // Pagination methods are no longer needed with AG Grid pagination
  // get totalPages(): number {
  //   return Math.ceil(this.filteredEmployees.length / this.itemsPerPage);
  // }
  
  // get paginatedEmployees(): Employee[] {
  //   const startIndex = (this.currentPage - 1) * this.itemsPerPage;
  //   const endIndex = startIndex + this.itemsPerPage;
  //   return this.filteredEmployees.slice(startIndex, endIndex);
  // }
  
  // changePage(page: number): void {
  //   if (page >= 1 && page <= this.totalPages) {
  //     this.currentPage = page;
  //   }
  // }
  
  // getPages(): number[] {
  //   const pages: number[] = [];
  //   const maxPages = 5; // Show max 5 page numbers in the pagination
  //   
  //   if (this.totalPages <= maxPages) {
  //     // If total pages are less than max pages, show all
  //     for (let i = 1; i <= this.totalPages; i++) {
  //       pages.push(i);
  //     }
  //   } else {
  //     // Always include first page
  //     pages.push(1);
  //     
  //     // Calculate start and end of the middle section
  //     let start = Math.max(2, this.currentPage - 1);
  //     let end = Math.min(this.totalPages - 1, this.currentPage + 1);
  //     
  //     // Adjust if we're near the start or end
  //     if (this.currentPage <= 3) {
  //       end = 3;
  //     } else if (this.currentPage >= this.totalPages - 2) {
  //       start = this.totalPages - 2;
  //     }
  //     
  //     // Add ellipsis if needed after first page
  //     if (start > 2) {
  //       pages.push(-1); // -1 represents ellipsis
  //     }
  //     
  //     // Add middle pages
  //     for (let i = start; i <= end; i++) {
  //       if (i > 1 && i < this.totalPages) {
  //         pages.push(i);
  //       }
  //     }
  //     
  //     // Add ellipsis if needed before last page
  //     if (end < this.totalPages - 1) {
  //       pages.push(-1); // -1 represents ellipsis
  //     }
  //     
  //     // Always include last page
  //     if (this.totalPages > 1) {
  //       pages.push(this.totalPages);
  //     }
  //   }
  //   
  //   return pages;
  // }

  viewEmployeeDetails(employee: Employee): void {
    if (employee && employee.empId) {
      // Navigate to the leave allocation details page with the employee ID
      this.router.navigate(['/leave-allocation-details', employee.empId]);
    }
  }

  initializeColumnDefs(): void {
    this.columnDefs = [
      {
        headerName: 'Employee Code',
        field: 'empCode',
        sortable: true,
        filter: true,
        width: 150
      },
      {
        headerName: 'Employee Name',
        valueGetter: (params) => this.getFullName(params.data),
        sortable: true,
        filter: true,
        flex: 1,
        minWidth: 200
      },
      {
        headerName: 'Branch',
        field: 'branchName',
        sortable: true,
        filter: true,
        width: 150
      },
      {
        headerName: 'Department',
        field: 'departmentName',
        sortable: true,
        filter: true,
        width: 180
      },
      {
        headerName: 'Organization',
        field: 'organizationName',
        sortable: true,
        filter: true,
        width: 200
      },
      {
        headerName: 'Actions',
        field: 'actions',
        sortable: false,
        filter: false,
        width: 100,
        pinned: 'right',
        cellRenderer: (params: any) => {
          return `
            <div class="action-buttons">
              <button class="btn btn-sm btn-primary edit-btn" 
                      data-action="view" 
                      data-id="${params.data.empId}" 
                      title="View Details">
                <i class="bi bi-eye"></i>
              </button>
            </div>
          `;
        }
      }
    ];
  }
}
