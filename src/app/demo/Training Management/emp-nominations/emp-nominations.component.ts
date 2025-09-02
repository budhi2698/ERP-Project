import { Component, OnInit, TemplateRef, ViewChild, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormControl } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { HttpClient } from '@angular/common/http';
import { finalize, debounceTime, distinctUntilChanged, takeUntil, catchError } from 'rxjs/operators';
import { Subject, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from 'src/app/core/services/auth.service';
import Swal from 'sweetalert2';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community';

interface TrainingProgram {
  programId: string;
  orgId: string;
  categoryId: string;
  programName: string;
  programCode: string;
  programType: string;
  deliveryMethod: string;
  durationHours: number;
  costPerParticipant: number;
  batchName: string;
  startDate: string;
  endDate: string;
  venue: string;
  maxSeats: number;
  seatsBooked: number;
  isActive: boolean;
  createdDate: string;
  modifiedDate: string;
  heldBy: string;
  // For backward compatibility
  location?: string;
  trainerName?: string;
  status?: string;
  description?: string;
}

interface TrainingNomination {
  id: string;
  programId: string;
  employeeId?: string;  // Made optional with ?
  employeeName: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdDate: string;
  modifiedDate: string;
  programName?: string;
  programCode?: string;
  startDate?: string;
  endDate?: string;
  location?: string;
  trainerName?: string;
}

interface EmployeeResponse {
  empId: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  empCode: string;
  contacts: any[];
  addresses: any[];
  qualifications: any[];
  bankDetails: any[];
  history: any[];
}

interface Employee {
  employeeId: string;
  firstName: string;
  lastName: string;
  empCode: string;
  fullName: string;
}

interface TrainingNominationWithProgram extends TrainingNomination {
  program?: TrainingProgram;
}

@Component({
  selector: 'app-emp-nominations',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    NgbModule,
    AgGridModule
  ],
  templateUrl: './emp-nominations.component.html',
  styleUrls: ['./emp-nominations.component.scss']
})
export class EmpNominationsComponent implements OnInit {
  // Data
  nominations: TrainingNominationWithProgram[] = [];
  programs: TrainingProgram[] = [];
  employees: Employee[] = [];
  filteredEmployees: Employee[] = [];
  loadingEmployees = false;
  // Holds all nominations for the training being viewed
  currentTrainingNominations: TrainingNominationWithProgram[] = [];
  
  // Pagination
  currentPage = 1;
  pageSize = 5;
  itemsPerPage = 10;
  totalPages = 1;
  
  // UI State
  filteredNominations: TrainingNominationWithProgram[] = [];
  currentNomination: TrainingNominationWithProgram | null = null;
  searchQuery = '';
  
  // AG Grid Properties
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  
  rowData: TrainingNominationWithProgram[] = [];
  
  columnDefs: ColDef[] = [
    {
      headerName: 'Training Name',
      field: 'programName',
      sortable: true,
      filter: true,
      flex: 2,
      minWidth: 200,
      cellRenderer: (params: any) => {
        const programCode = params.data.programCode ? `<div class="text-muted small">${params.data.programCode}</div>` : '';
        return `<div>${params.value || 'N/A'}</div>${programCode}`;
      }
    },
    {
      headerName: 'Employee Name',
      field: 'employeeName',
      sortable: true,
      filter: true,
      flex: 1.5,
      minWidth: 150
    },
    {
      headerName: 'Nominated Date',
      field: 'createdDate',
      sortable: true,
      filter: true,
      valueFormatter: (params) => params.value ? new Date(params.value).toLocaleDateString() : 'N/A',
      flex: 1.2,
      minWidth: 120
    },
    {
      headerName: 'Status',
      field: 'status',
      sortable: true,
      filter: true,
      cellRenderer: (params: any) => {
        const status = params.value;
        const badgeClass = this.getStatusBadgeClass(status);
        const displayText = params.data.isApprovedGroupRow ? `Approved (${this.countApprovedInTraining(params.data)})` : (status || 'N/A');
        return `<span class="badge ${badgeClass}">${displayText}</span>`;
      },
      width: 130
    },
    {
      headerName: 'Training Period',
      field: 'startDate',
      sortable: true,
      filter: true,
      valueGetter: (params) => {
        const startDate = params.data.startDate ? new Date(params.data.startDate).toLocaleDateString() : 'N/A';
        const endDate = params.data.endDate ? new Date(params.data.endDate).toLocaleDateString() : 'N/A';
        return `${startDate} - ${endDate}`;
      },
      flex: 1.5,
      minWidth: 180
    },
    {
      headerName: 'Location',
      field: 'location',
      sortable: true,
      filter: true,
      flex: 1,
      minWidth: 120
    },
    {
      headerName: 'Trainer',
      field: 'trainerName',
      sortable: true,
      filter: true,
      flex: 1,
      minWidth: 120
    },
    {
      headerName: 'Actions',
      field: 'actions',
      sortable: false,
      filter: false,
      width: 120,
      pinned: 'right',
      cellRenderer: (params: any) => {
        const isApprovedGroupRow = params.data.isApprovedGroupRow;
        const canEdit = this.canEdit();
        const canDelete = this.canDelete();
        
        let buttons = `
          <div class="action-buttons">
            <button class="view-btn" data-action="view" data-id="${params.data.id}" title="View">
              <i class="bi bi-eye"></i>
            </button>
        `;
        
        if (canEdit && !isApprovedGroupRow) {
          buttons += `
            <button class="edit-btn" data-action="edit" data-id="${params.data.id}" title="Edit">
              <i class="bi bi-pencil"></i>
            </button>
          `;
        }
        
        if (canDelete && !isApprovedGroupRow) {
          buttons += `
            <button class="delete-btn" data-action="delete" data-id="${params.data.id}" title="Delete">
              <i class="bi bi-trash"></i>
            </button>
          `;
        }
        
        buttons += `</div>`;
        return buttons;
      }
    }
  ];
  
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
    onCellClicked: (event: any) => this.onCellClicked(event),
    overlayNoRowsTemplate: 
      `<div class="text-center py-5">
        <h4 class="mt-3 text-muted">No Data Available</h4>
      </div>`
  };
  
  // Date range for filtering
  dateRange: [Date | null, Date | null] = [null, null];
  
  // Observables
  private employeeSearchInput$ = new Subject<string>();
  private destroy$ = new Subject<void>();
  
  
  // API Configuration
  private apiUrl = environment.apiUrl;
  
  // UI State
  isEditMode = false;
  isLoading = false;
  errorMessage = '';
  form: FormGroup;
  showEmployeeDropdown = false;
  employeeSearchControl = new FormControl('');
  
  // Template Refs
  @ViewChild('trainingModal') private trainingModalRef!: TemplateRef<any>;
  @ViewChild('viewTrainingModal') private viewTrainingModalRef!: TemplateRef<any>;
  private modalRef: any;

  constructor(
    private fb: FormBuilder,
    private modalService: NgbModal,
    private http: HttpClient,
    private authService: AuthService // Add this

  ) {
    this.initializeForm();
  }

  // Ensure only one row per training (per category + training name)
  private getUniqueNominationsByTraining(list: TrainingNominationWithProgram[]): TrainingNominationWithProgram[] {
    const seen = new Set<string>();
    const unique: TrainingNominationWithProgram[] = [];
    for (const n of list) {
      const categoryId = n.program?.categoryId || '';
      const name = (n.programName || n.program?.programName || '').trim().toLowerCase();
      const key = `${categoryId}|${name}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(n);
      }
    }
    return unique;
  }

  // Key builder for grouping nominations by training
  private getTrainingKey(n: TrainingNominationWithProgram): string {
    // Use programId as the canonical grouping key to avoid collisions
    // when multiple programs share the same name within a category.
    // This prevents phantom counts like "Approved (4)" from other similarly named programs.
    return (n.programId || n.program?.programId || '').toString();
  }

  // Build display rows:
  // - Include every non-approved nomination as its own row (Pending/Rejected separate rows)
  // - Include ONE Approved row per training (represents all approved nominations for that training)
  private getDisplayRows(list: TrainingNominationWithProgram[]): TrainingNominationWithProgram[] {
    const groups = new Map<string, TrainingNominationWithProgram[]>();
    for (const n of list) {
      const key = this.getTrainingKey(n);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(n);
    }
    const rows: TrainingNominationWithProgram[] = [];
    for (const [, items] of groups) {
      const approved = items.filter(i => (i.status || '').toLowerCase() === 'approved');
      const nonApproved = items.filter(i => (i.status || '').toLowerCase() !== 'approved');
      // Add each non-approved as its own row
      rows.push(...nonApproved);
      // Add one approved representative row if any
      if (approved.length > 0) {
        const rep = { ...approved[0] } as any;
        rep.isApprovedGroupRow = true;
        rows.push(rep as TrainingNominationWithProgram);
      }
    }
    return rows;
  }

  // Count approved nominations for the same training as the given nomination
  countApprovedInTraining(nomination: TrainingNominationWithProgram): number {
    const programId = (nomination.programId || nomination.program?.programId || '').toString();
    if (!programId) return 0;
    return this.nominations.filter(n => {
      const nProgramId = (n.programId || n.program?.programId || '').toString();
      return nProgramId === programId && (n.status || '').toLowerCase() === 'approved';
    }).length;
  }

  // Define status options as a constant for reusability
  readonly NOMINATION_STATUS = {
    PENDING: 'Pending',
    APPROVED: 'Approved',
    REJECTED: 'Rejected'
  } as const;

  initializeForm(): void {
    this.form = this.fb.group({
      id: [''],
      employeeId: ['', [
        Validators.required,
        Validators.pattern('^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$')
      ]],
      programId: ['', [
        Validators.required,
        Validators.pattern('^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$')
      ]],
      justification: ['', [
        Validators.required,
        Validators.minLength(10),
        Validators.maxLength(1000)
      ]],
      status: [this.NOMINATION_STATUS.PENDING, [
        Validators.required,
        Validators.pattern(`^(${Object.values(this.NOMINATION_STATUS).join('|')})$`)
      ]],
      employeeSearch: ['']
    });
  }
 canEdit(): boolean {
    const user = this.authService.currentUserValue;
    if (!user) return false;
    return ['Admin', 'HR', 'Manager'].includes(user.roleName);
  }

  canDelete(): boolean {
    const user = this.authService.currentUserValue;
    if (!user) return false;
    return ['Admin', 'HR'].includes(user.roleName); // Only Admin and HR can delete
  }

  canAdd(): boolean {
    return this.canEdit(); // Same permissions as edit
  }

  canExport(): boolean {
    return this.canEdit(); // Same permissions as edit
  }
  
  ngOnInit(): void {
    this.initializeForm();
    this.loadPrograms();
    this.setupEmployeeSearch();
    this.loadEmployees();
    
    // Set up the employee search
    this.employeeSearchControl.valueChanges.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(searchTerm => {
      if (searchTerm) {
        this.filterEmployees(searchTerm);
        this.showEmployeeDropdown = true;
      } else {
        this.filteredEmployees = [...this.employees];
        this.showEmployeeDropdown = true;
      }
    });
  }

  onGridReady(params: GridReadyEvent) {
    this.gridApi = params.api;
  }
  
  onCellClicked(event: any): void {
    const target = event.event.target as HTMLElement;
    const actionButton = target.closest('.action-buttons button');

    if (actionButton) {
      const action = actionButton.getAttribute('data-action');
      const nominationId = actionButton.getAttribute('data-id');
      const nomination = this.nominations.find(n => n.id === nominationId);
  
      if (nomination) {
        if (action === 'view') {
          this.openViewModal(nomination);
        } else if (action === 'edit') {
          this.openEditModal(nomination);
        } else if (action === 'delete') {
          this.confirmDelete(nomination.id);
        }
      }
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private setupEmployeeSearch(): void {
    // Initialize with all employees
    this.filteredEmployees = [...this.employees];
  }

  private filterEmployees(searchTerm: string): void {
    if (!searchTerm) {
      this.filteredEmployees = [...this.employees];
      return;
    }
    
    const term = searchTerm.toLowerCase().trim();
    this.filteredEmployees = this.employees.filter(emp => {
      return (emp.fullName && emp.fullName.toLowerCase().includes(term)) ||
             (emp.empCode && emp.empCode.toLowerCase().includes(term));
    });
  }

  selectEmployee(employee: Employee): void {
    if (!employee) return;
    
    this.form.patchValue({
      employeeId: employee.employeeId,
      employeeSearch: employee.fullName
    });
    this.employeeSearchControl.setValue(employee.fullName);
    this.showEmployeeDropdown = false;
  }

  onEmployeeBlur(): void {
    // Small delay to allow click events to fire before hiding the dropdown
    setTimeout(() => {
      this.showEmployeeDropdown = false;
    }, 200);
  }

  loadPrograms(): void {
    this.isLoading = true;
    const url = `${this.apiUrl}/api/v1/training/programs`;
    // Fetching programs from API
    
    this.http.get<TrainingProgram[]>(url, {
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    })
    .pipe(finalize(() => this.isLoading = false))
    .subscribe({
      next: (programs) => {
        // Programs loaded successfully
        // Deduplicate programs so the same training name appears only once per category
        // Key: categoryId + programName (case-insensitive, trimmed)
        const seen = new Set<string>();
        this.programs = (programs || []).filter(p => {
          const key = `${(p.categoryId || '').toLowerCase()}|${(p.programName || '').trim().toLowerCase()}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        this.loadNominations();
      },
      error: (error) => {
        console.error('Error loading programs:', error);
        Swal.fire({
          title: 'Error',
          text: 'Failed to load training programs. Please check your connection and try again.',
          icon: 'error'
        });
      }
    });
  }

  loadNominations(): void {
    this.isLoading = true;
    
    // If there are no programs, load them first
    if (this.programs.length === 0) {
      this.loadPrograms();
      return;
    }

    // Get all program IDs
    const programIds = this.programs.map(p => p.programId);
    
    // If there are no programs, set empty nominations and return
    if (programIds.length === 0) {
      this.nominations = [];
      this.rowData = []; // Clear AG Grid rowData
      this.isLoading = false;
      return;
    }

    // Create an array of promises to fetch nominations for each program
    const nominationPromises = programIds.map(programId => 
      this.http.get<TrainingNomination[]>(`${this.apiUrl}/api/v1/training/nominations/program/${programId}`, {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      }).pipe(
        catchError(error => {
          console.error(`Error loading nominations for program ${programId}:`, error);
          return of([]); // Return empty array on error to continue with other requests
        })
      ).toPromise()
    );

    // Process all nomination requests
    Promise.all(nominationPromises)
      .then(nominationArrays => {
        // Reset nominations array
        this.nominations = [];
        
        // Process each program's nominations
        nominationArrays.forEach((nominations, index) => {
          const programId = programIds[index];
          const program = this.programs.find(p => p.programId === programId);
          
          if (!program || !Array.isArray(nominations)) return;
          
          // Map nominations with program details and normalize critical fields
          const nominationsWithProgram = nominations.map(nomination => {
            // If we already have the employee name, use it
            const employeeName = (nomination as any).employeeName || '';
            const normalizedProgramId = (nomination as any).programId || program.programId;
            const normalizedId = (nomination as any).id || (nomination as any).nominationId;

            return {
              ...nomination,
              // Ensure canonical identifiers are present
              id: normalizedId,
              programId: normalizedProgramId,
              employeeId: (nomination as any).employeeId || (nomination as any).empId, // Handle different ID field names
              employeeName: employeeName,
              programName: program.programName,
              programCode: program.programCode,
              startDate: program.startDate,
              endDate: program.endDate,
              location: program.venue || program.location,
              trainerName: program.heldBy || program.trainerName,
              program: program
            } as TrainingNominationWithProgram;
          });
          
          this.nominations = [...this.nominations, ...nominationsWithProgram];
        });
        
        // First, enrich from cached employees to avoid unknown names
        this.updateNominationEmployeeNamesFromCache();
        // Build display rows: non-approved individually + one approved group row per training
        this.rowData = this.getDisplayRows(this.nominations); // Set rowData for AG Grid
        // This is no longer needed as AG Grid handles pagination and filtering
        // this.filteredNominations = this.getDisplayRows(this.nominations);
        // this.updateTotalPages();
        this.isLoading = false;
        
        // Fetch employee names for all nominations
        this.fetchEmployeeNamesForNominations();
      })
      .catch(error => {
        console.error('Error processing nominations:', error);
        this.isLoading = false;
        Swal.fire('Error', 'Failed to process training nominations', 'error');
      })
      .finally(() => {
        this.isLoading = false;
      });
  }

  // Fetch employee names for all nominations that don't have a name
  private fetchEmployeeNamesForNominations(): void {
    this.nominations.forEach(nomination => {
      if (nomination.employeeId && !nomination.employeeName) {
        this.fetchAndUpdateEmployeeName(nomination);
      }
    });
  }

  // Use cached employees list to fill missing names without extra API calls
  private updateNominationEmployeeNamesFromCache(target?: TrainingNominationWithProgram[]): void {
    const list = target ?? this.nominations;
    if (!Array.isArray(list) || this.employees.length === 0) return;
    const byId = new Map(this.employees.map(e => [e.employeeId, e.fullName]));
    list.forEach(n => {
      if (!n.employeeName && n.employeeId) {
        const fullName = byId.get(n.employeeId);
        if (fullName) n.employeeName = fullName;
      }
    });
  }


  // Fetch employee by ID and update the nomination with the employee's name
  private fetchAndUpdateEmployeeName(nomination: TrainingNominationWithProgram): void {
    if (!nomination.employeeId) return;
    
    this.http.get<any>(`${this.apiUrl}/api/v1/employees/${nomination.employeeId}`).pipe(
      catchError(error => {
        console.error(`Error fetching employee ${nomination.employeeId}:`, error);
        return of(null);
      })
    ).subscribe(employeeData => {
      if (employeeData) {
        const emp = employeeData.employee || employeeData;
        const firstName = emp.firstName || emp.first_name || emp.empFirstName || emp.name?.first || '';
        const lastName = emp.lastName || emp.last_name || emp.empLastName || emp.name?.last || '';
        const middleName = (emp.middleName || emp.middle_name || emp.empMiddleName || emp.name?.middle || '').trim();
        
        const nameParts = [firstName];
        if (middleName) nameParts.push(middleName);
        nameParts.push(lastName);
        const fullName = nameParts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        
        // Update the nomination with the employee's name
        const updatedNomination = this.nominations.find(n => n.id === nomination.id);
        if (updatedNomination) {
          updatedNomination.employeeName = fullName;
          // this.gridApi.applyTransaction({ update: [updatedNomination] }); // Update row in AG Grid
          this.rowData = [...this.rowData]; // Trigger AG Grid change detection
        }
      }
    });
  }

  loadEmployees(): void {
    this.loadingEmployees = true;
    const url = `${this.apiUrl}/api/v1/employees`;
    
    this.http.get<any>(url, { observe: 'response' }).pipe(
      finalize(() => this.loadingEmployees = false)
    ).subscribe({
      next: (httpResponse) => {
        const response = httpResponse.body;
        
        if (response == null) {
          console.error('Empty response received from server');
          Swal.fire('Error', 'Received empty response from server', 'error');
          return;
        }
        
        let employeesData = [];
        
        if (Array.isArray(response)) {
          employeesData = response;
        } else if (Array.isArray(response.data)) {
          employeesData = response.data;
        } else if (Array.isArray(response.items)) {
          employeesData = response.items;
        } else if (typeof response === 'object' && response !== null) {
          employeesData = Object.values(response).find(Array.isArray) || [];
        }
        
        if (!Array.isArray(employeesData)) {
          console.error('Unexpected response format. Expected an array but got:', typeof response);
          console.error('Full response:', response);
          Swal.fire('Error', 'Unexpected employee data format received', 'error');
          return;
        }
        
        this.employees = employeesData.map(item => {
          const emp = item.employee || item;
          
          const firstName = emp.firstName || emp.first_name || emp.empFirstName || emp.name?.first || '';
          const lastName = emp.lastName || emp.last_name || emp.empLastName || emp.name?.last || '';
          const middleName = (emp.middleName || emp.middle_name || emp.empMiddleName || emp.name?.middle || '').trim();
          
          const nameParts = [firstName];
          if (middleName) nameParts.push(middleName);
          nameParts.push(lastName);
          const fullName = nameParts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
          
          const employeeData = {
            employeeId: emp.empId || emp.id || emp.employeeId || emp._id || '',
            firstName: firstName,
            lastName: lastName,
            empCode: emp.empCode || emp.employeeCode || emp.empNo || emp.employeeNo || emp.code || '',
            fullName: fullName
          };
          
          return employeeData;
        }).filter(emp => {
          // Only include employees with at least a first or last name and an ID
          const isValid = (emp.firstName || emp.lastName) && emp.employeeId;
          if (!isValid) {
            console.warn('Filtering out invalid employee data (missing name or ID):', emp);
          } else {
            // Valid employee data processed
          }
          return isValid;
        }) as Employee[];
        
        // Successfully processed employees
        
        if (this.employees.length === 0) {
          console.warn('No valid employees found in the response');
          // Removed the Swal.fire call that was showing on page load
        }
        
        // Initialize filtered employees with all employees
        this.filteredEmployees = [...this.employees];

        // Backfill any missing employee names in nominations from cache
        this.updateNominationEmployeeNamesFromCache();
      },
      error: (error) => {
        console.error('Error loading employees:', error);
        
        // Log detailed error information
        if (error.error instanceof ErrorEvent) {
          // Client-side or network error
          console.error('Client-side error:', error.error.message);
        } else {
          // Backend returned an unsuccessful response code
          console.error(`Backend returned code ${error.status}, body was:`, error.error);
        }
        
        // Try to extract a meaningful error message
        let errorMessage = 'Failed to load employees';
        if (error.error && typeof error.error === 'object') {
          errorMessage = error.error.message || JSON.stringify(error.error);
        } else if (error.message) {
          errorMessage = error.message;
        }
        
        console.error('Full error details:', error);
        Swal.fire('Error', errorMessage, 'error');
      }
    });
  }

  applySearch(): void {
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchQuery);
    }
  }

  openAddModal(): void {
    this.isEditMode = false;
    this.currentNomination = null;
    this.form.reset({
      status: 'Pending',
      programId: '',
      employeeId: '',
      employeeName: '',
      justification: ''
    });
    this.modalRef = this.modalService.open(this.trainingModalRef, { size: 'lg' });
  }

  openEditModal(nomination: TrainingNominationWithProgram): void {
    this.isEditMode = true;
    this.currentNomination = { ...nomination };
    this.form.patchValue({
      employeeId: nomination.employeeId || '',
      employeeName: nomination.employeeName || '',
      programId: nomination.programId || '',
      justification: (nomination as any).justification || '',
      status: nomination.status || 'Pending',
      startDate: nomination.startDate ? new Date(nomination.startDate).toISOString().substring(0, 10) : '',
      endDate: nomination.endDate ? new Date(nomination.endDate).toISOString().substring(0, 10) : '',
      location: nomination.location || '',
      trainerName: nomination.trainerName || ''
    });
    // Ensure the employee name is visible in the search input
    if (nomination.employeeName) {
      this.employeeSearchControl.setValue(nomination.employeeName);
      this.showEmployeeDropdown = false;
    }
    this.modalRef = this.modalService.open(this.trainingModalRef, { size: 'lg' });
  }

  openViewModal(nomination: TrainingNominationWithProgram): void {
    this.currentNomination = nomination;
    // Determine group for this training
    const isApprovedGroup = (nomination as any).isApprovedGroupRow || (nomination.status || '').toLowerCase() === 'approved';
    const categoryId = nomination.program?.categoryId || '';
    const name = (nomination.programName || nomination.program?.programName || '').trim().toLowerCase();
    const inSameTraining = (n: TrainingNominationWithProgram) => {
      const nCategory = n.program?.categoryId || '';
      const nName = (n.programName || n.program?.programName || '').trim().toLowerCase();
      return nCategory === categoryId && nName === name;
    };
    if (isApprovedGroup) {
      // Show all approved employees for this training
      this.currentTrainingNominations = this.nominations.filter(n => inSameTraining(n) && (n.status || '').toLowerCase() === 'approved');
    } else {
      // Show only this employee (pending/rejected row)
      this.currentTrainingNominations = [nomination];
    }
    // Ensure we try to fetch any missing employee names
    this.updateNominationEmployeeNamesFromCache(this.currentTrainingNominations);
    this.fetchEmployeeNamesForNominations();
    this.modalRef = this.modalService.open(this.viewTrainingModalRef, { size: 'lg' });
  }

  saveNomination(): void {
    // On edit (status-only update), do not block on full form validation
    if (!this.isEditMode && this.form.invalid) {
      return;
    }

    const formData = this.form.value;
    const apiUrl = environment.apiUrl;

    // Creation flow (POST full payload)
    if (!this.isEditMode) {
      const nominationData = {
        empId: formData.employeeId,
        programId: formData.programId,
        justification: formData.justification || '',
        status: formData.status || 'Pending'
      };
      this.isLoading = true;
      this.http.post(`${apiUrl}/api/v1/training/nominations`, nominationData)
        .pipe(finalize(() => this.isLoading = false))
        .subscribe({
          next: () => {
            Swal.fire({
              title: 'Success!',
              text: 'Training nomination created successfully.',
              icon: 'success',
              confirmButtonText: 'OK'
            });
            this.loadNominations();
            this.modalRef.close();
          },
          error: (error) => {
            console.error('Error creating training nomination:', error);
            Swal.fire({
              title: 'Error!',
              text: 'An error occurred while saving the training nomination. Please try again.',
              icon: 'error',
              confirmButtonText: 'OK'
            });
          }
        });
      return;
    }

    // Edit flow (PATCH status). If nominationId is missing, fetch via employee endpoint
    const desiredStatus: string = formData.status || 'Pending';
    const tryPatch = (nominationId: string) => {
      this.isLoading = true;
      this.http.patch(
        `${apiUrl}/api/v1/training/nominations/${nominationId}/status?status=${encodeURIComponent(desiredStatus)}`,
        {}
      ).pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: () => {
          Swal.fire({
            title: 'Success!',
            text: `Nomination status updated to ${desiredStatus}.`,
            icon: 'success',
            confirmButtonText: 'OK'
          });
          this.loadNominations();
          this.modalRef.close();
        },
        error: (error) => {
          console.error('Error updating nomination status:', error);
          Swal.fire({
            title: 'Error!',
            text: 'Failed to update nomination status. Please try again.',
            icon: 'error',
            confirmButtonText: 'OK'
          });
        }
      });
    };

    // If we already have a nominationId, patch directly
    if ((this.currentNomination as any)?.nominationId) {
      tryPatch((this.currentNomination as any).nominationId as string);
      return;
    }

    // Otherwise, fetch nominations by employee and locate the matching record
    const empId = this.currentNomination?.employeeId || formData.employeeId;
    const programId = this.currentNomination?.programId || formData.programId;
    if (!empId) {
      Swal.fire('Error', 'Employee ID is missing; cannot resolve nomination ID for update.', 'error');
      return;
    }

    this.isLoading = true;
    this.http.get<any[]>(`${apiUrl}/api/v1/training/nominations/employee/${empId}`)
      .pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: (noms) => {
          let match: any | null = null;
          if (Array.isArray(noms)) {
            // Prefer matching by programId if available, else by programCode/name
            if (programId) {
              match = noms.find(n => n.programId === programId) || null;
            }
            // Fallbacks only if additional info exists on items (programCode/name not guaranteed by API sample)
          }
          const nominationId = match?.nominationId || match?.id;
          if (!nominationId) {
            Swal.fire('Error', 'Could not find the nomination ID for this employee/training.', 'error');
            return;
          }
          // Cache the id for future use
          if (this.currentNomination) (this.currentNomination as any).nominationId = nominationId as any;
          tryPatch(nominationId);
        },
        error: (error) => {
          console.error('Error fetching nominations by employee:', error);
          Swal.fire('Error', 'Failed to fetch nomination details for update.', 'error');
        }
      });
  }

  confirmDelete(id: string): void {
    Swal.fire({
      title: 'Are you sure?',
      text: 'You will not be able to recover this nomination record!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'No, keep it',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d',
    }).then((result) => {
      if (result.isConfirmed) {
        this.deleteNomination(id);
      }
    });
  }

  private deleteNomination(id: string): void {
    this.isLoading = true;
    this.http.delete(`${environment.apiUrl}/api/v1/training/nominations/${id}`)
      .pipe(
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: () => {
          Swal.fire({
            title: 'Deleted!',
            text: 'The nomination record has been deleted.',
            icon: 'success',
            confirmButtonText: 'OK'
          });
          this.loadNominations();
        },
        error: (error) => {
          console.error('Error deleting nomination record:', error);
          Swal.fire({
            title: 'Error!',
            text: 'An error occurred while deleting the nomination record. Please try again.',
            icon: 'error',
            confirmButtonText: 'OK'
          });
        }
      });
  }

  private showSuccess(message: string): void {
    Swal.fire({
      icon: 'success',
      title: 'Success',
      text: message,
      timer: 2000,
      showConfirmButton: false
    });
  }

  private formatDateForInput(dateString: string): string {
    const date = new Date(dateString);
    return date.toISOString().split('T')[0];
  }

  // Removed pagination methods as AG Grid handles it
  // updateTotalPages(): void {
  //   this.totalPages = Math.ceil(this.filteredNominations.length / this.itemsPerPage) || 1;
  // }
  
  // get paginatedNominations(): TrainingNominationWithProgram[] {
  //   const start = (this.currentPage - 1) * this.itemsPerPage;
  //   return this.filteredNominations.slice(start, start + this.itemsPerPage);
  // }
  
  formatDate(dateString: string | undefined): string {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString();
  }

  // Removed pagination methods as AG Grid handles it
  // onPageChange(page: number): void {
  //   if (page >= 1 && page <= this.totalPages) {
  //     this.currentPage = page;
  //     window.scrollTo({ top: 0, behavior: 'smooth' });
  //   }
  // }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'Approved':
        return 'bg-success';
      case 'Rejected':
        return 'bg-danger';
      default: // Pending
        return 'bg-secondary';
    }
  }
}