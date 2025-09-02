import { Component, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { finalize } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { TrainingService, TrainingProgram, TrainingNomination } from '../../../services/training.service';
import { AuthService } from '../../../core/services/auth.service';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community';

interface TrainingNominationExtended extends Partial<TrainingNomination> {
  employeeName?: string;
  employeeId?: string;
  nominationDate?: string;
  createdDate?: string;
  status: string;
}

interface TrainingProgramWithNominations extends Omit<TrainingProgram, 'status' | 'venue' | 'location' | 'trainerName' | 'seatsBooked' | 'maxSeats' | 'description'> {
  nominations?: TrainingNominationExtended[];
  status?: string;
  venue?: string;
  location?: string;
  trainerName?: string;
  seatsBooked?: number;
  maxSeats?: number;
  maxParticipants?: number;
  programDescription?: string;
  participants?: any[];
}

@Component({
  selector: 'app-emp-programs',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    NgbModule,
    AgGridModule
  ],
  templateUrl: './emp-training.component.html',
  styleUrls: ['./emp-training.component.scss']
})
export class EmpTrainingComponent implements OnInit {
  trainingPrograms: TrainingProgramWithNominations[] = [];
  filteredPrograms: TrainingProgramWithNominations[] = [];
  organizations: { orgId: string; orgName: string }[] = [];
  allCategories: { categoryId: string; categoryName: string; orgId: string | null; isActive?: boolean }[] = [];
  filteredCategories: { categoryId: string; categoryName: string }[] = [];
  currentProgram: TrainingProgramWithNominations | null = null;
  isLoading = false;
  currentTraining: TrainingProgramWithNominations | null = null;

  searchQuery = '';
  dateRange: [Date | null, Date | null] = [null, null];
  
  // AG Grid Properties
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  
  rowData: TrainingProgramWithNominations[] = [];
  
  columnDefs: ColDef[] = [
    {
      headerName: 'Program Name',
      field: 'programName',
      sortable: true,
      filter: true,
      flex: 2,
      minWidth: 200,
      cellRenderer: (params: any) => {
        const description = params.data.description ? `<div class="text-muted small">${params.data.description}</div>` : '';
        return `${params.value}${description}`;
      }
    },
    {
      headerName: 'Code',
      field: 'programCode',
      sortable: true,
      filter: true,
      flex: 1,
      minWidth: 100
    },
    {
      headerName: 'Start Date',
      field: 'startDate',
      sortable: true,
      filter: true,
      valueFormatter: (params) => params.value ? new Date(params.value).toLocaleDateString() : 'N/A',
      flex: 1.2,
      minWidth: 120
    },
    {
      headerName: 'End Date',
      field: 'endDate',
      sortable: true,
      filter: true,
      valueFormatter: (params) => params.value ? new Date(params.value).toLocaleDateString() : 'N/A',
      flex: 1.2,
      minWidth: 120
    },
    {
      headerName: 'Status',
      field: 'isActive',
      sortable: true,
      filter: true,
      valueFormatter: (params) => (params.value ? 'Active' : 'Inactive'),
      cellRenderer: (params: any) => {
        const status = params.value;
        const badgeClass = status ? 'bg-success' : 'bg-danger';
        const text = status ? 'Active' : 'Inactive';
        return `<span class="badge ${badgeClass}">${text}</span>`;
      },
      width: 100
    },
    {
      headerName: 'Location',
      field: 'venue',
      sortable: true,
      filter: true,
      flex: 1.5,
      minWidth: 150
    },
    {
      headerName: 'Held By',
      field: 'heldBy',
      sortable: true,
      filter: true,
      flex: 1.5,
      minWidth: 150
    },
    {
      headerName: 'Participants',
      field: 'seatsBooked',
      sortable: true,
      filter: false,
      valueGetter: (params) => `${params.data.seatsBooked || 0}/${params.data.maxSeats || 0}`,
      width: 120
    },
    {
      headerName: 'Actions',
      field: 'actions',
      sortable: false,
      filter: false,
      width: 120,
      pinned: 'right',
      cellRenderer: (params: any) => {
        if (!this.canEdit()) return '';
        return `
          <div class="action-buttons">
            <button class="view-btn" data-action="view" data-id="${params.data.programId}" title="View">
              <i class="bi bi-eye"></i>
            </button>
            <button class="edit-btn" data-action="edit" data-id="${params.data.programId}" title="Edit">
              <i class="bi bi-pencil"></i>
            </button>
            <button class="delete-btn" data-action="delete" data-id="${params.data.programId}" title="Delete">
              <i class="bi bi-trash"></i>
            </button>
          </div>
        `;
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
  
  currentPage = 1;
  itemsPerPage = 10;
  totalPages = 1;
  
  isEditMode = false;
  errorMessage = '';
  
  canViewDetails: boolean = true; // Allow all users to view details

  form: FormGroup;

  @ViewChild('trainingModal') private trainingModalRef!: TemplateRef<any>;
  @ViewChild('viewTrainingModal') private viewTrainingModalRef!: TemplateRef<any>;
  private modalRef: any;

  constructor(
    private trainingService: TrainingService,
    private modalService: NgbModal,
    private fb: FormBuilder,
    private authService: AuthService
  ) {
    this.currentTraining = {
      programId: '',
      programName: '',
      programCode: '',
      startDate: new Date(),
      endDate: new Date(new Date().setDate(new Date().getDate() + 7)),
      venue: '',
      location: '',
      trainerName: '',
      status: 'Draft',
      seatsBooked: 0,
      maxSeats: 0,
      maxParticipants: 0,
      nominations: [],
      participants: [],
      orgId: '',
      categoryId: '',
      programType: 'In-House',
      deliveryMethod: 'In-Person',
      description: '',
      isActive: true
    } as unknown as TrainingProgramWithNominations;

    this.form = this.fb.group({
      orgId: ['', Validators.required],
      categoryId: ['', Validators.required],
      programName: ['', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(200)
      ]],
      programCode: ['', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(50),
        Validators.pattern('^[a-zA-Z0-9_-]+$')
      ]],
      programType: ['In-House', Validators.required],
      deliveryMethod: ['In-Person', Validators.required],
      startDate: ['', Validators.required],
      endDate: ['', Validators.required],
      durationHours: [8, [
        Validators.required, 
        Validators.min(1),
        Validators.max(1000)
      ]],
      costPerParticipant: [0, [
        Validators.required, 
        Validators.min(0)
      ]],
      batchName: ['', Validators.maxLength(100)],
      heldBy: ['', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(100)
      ]],
      venue: ['', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(200)
      ]],
      maxSeats: [20, [
        Validators.required, 
        Validators.min(1),
        Validators.max(1000)
      ]],
      isActive: [true],
      description: ['', Validators.maxLength(1000)]
    }, { 
      validators: [
        this.dateRangeValidator,
      ] 
    });
  }

  canEdit(): boolean {
    return this.authService.hasFullAccess() || 
           this.authService.hasPermissionForModule('training', 'write');
  }

  ngOnInit(): void {
    this.loadOrganizations();
    this.loadAllCategories();
    this.loadTrainingPrograms();
    
    this.form.get('orgId')?.valueChanges.subscribe(orgId => {
      this.filterCategoriesByOrganization(orgId);
    });
  }

  loadAllCategories(): void {
    this.isLoading = true;
    this.trainingService.getTrainingCategories()
      .pipe(
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (categories) => {
          if (!Array.isArray(categories)) {
            console.error('Expected an array of categories but got:', typeof categories);
            this.allCategories = [];
            return;
          }
          
          this.allCategories = categories.map(cat => ({
            categoryId: cat.categoryId,
            categoryName: cat.categoryName,
            orgId: cat.orgId,
            isActive: cat.isActive
          }));
          
          const currentOrgId = this.form.get('orgId')?.value;
          this.filterCategoriesByOrganization(currentOrgId);
        },
        error: (error) => {
          console.error('Error loading categories:', error);
          this.allCategories = [];
          this.filteredCategories = [];
          this.form.get('categoryId')?.reset('');
          Swal.fire('Error', 'Failed to load categories', 'error');
        }
      });
  }

  filterCategoriesByOrganization(orgId: string | null): void {
    if (!orgId) {
      this.filteredCategories = []; // If no organization is selected, show no categories
    } else {
      this.filteredCategories = this.allCategories
        .filter(cat => cat.orgId === orgId)
        .map(({ categoryId, categoryName }) => ({ categoryId, categoryName }));
    }
    
    if (this.filteredCategories.length === 1) {
      this.form.get('categoryId')?.setValue(this.filteredCategories[0].categoryId);
    } else {
      this.form.get('categoryId')?.reset('');
    }
  }

  loadOrganizations(): void {
    this.isLoading = true;
    this.trainingService.getOrganizations()
      .pipe(
        finalize(() => {
          this.isLoading = false;
          // After organizations are loaded, ensure orgId is set in the form if available
          const currentOrgId = this.form.get('orgId')?.value;
          if (!currentOrgId && this.organizations.length > 0) {
            this.form.get('orgId')?.setValue(this.organizations[0].orgId);
          }
          // Now filter categories based on the (potentially newly set) orgId
          this.filterCategoriesByOrganization(this.form.get('orgId')?.value);
        })
      )
      .subscribe({
        next: (organizations) => {
          this.organizations = organizations || [];
        },
        error: (error) => {
          console.error('Error loading organizations:', error);
          Swal.fire('Error', 'Failed to load organizations', 'error');
        }
      });
  }

  loadTrainingPrograms(): void {
    this.isLoading = true;
    this.trainingService.getTrainingPrograms()
      .pipe(
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (programs) => {
          this.trainingPrograms = programs;
          this.rowData = [...this.trainingPrograms]; // Set rowData for AG Grid
          this.loadNominationsForPrograms();
        },
        error: (error) => {
          console.error('Error loading training programs:', error);
          Swal.fire('Error', 'Failed to load training programs', 'error');
          this.rowData = []; // Ensure rowData is empty on error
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
      const programId = actionButton.getAttribute('data-id');
      const program = this.trainingPrograms.find(p => p.programId === programId);
  
      if (program) {
        if (action === 'view') {
          this.openViewModal(program);
        } else if (action === 'edit') {
          this.openEditModal(program);
        } else if (action === 'delete') {
          this.confirmDelete(program.programId);
        }
      }
    }
  }

  loadNominationsForPrograms(): void {
    this.trainingPrograms.forEach(program => {
      this.trainingService.getNominationsByProgram(program.programId)
        .subscribe({
          next: (nominations) => {
            program.nominations = nominations;
            if (nominations && nominations.length > 0) {
              program.status = nominations[0].status;
            } else {
              program.status = 'No Nominations';
            }
            program.seatsBooked = nominations?.length || 0;
            this.rowData = [...this.trainingPrograms]; // Trigger AG Grid change detection
          },
          error: (error) => {
            console.error(`Error loading nominations for program ${program.programId}:`, error);
            program.status = 'Error loading status';
            program.seatsBooked = 0;
            this.rowData = [...this.trainingPrograms]; // Trigger AG Grid change detection
          }
        });
    });
  }

  dateRangeValidator(group: FormGroup): { [key: string]: boolean } | null {
    const startDate = group.get('startDate')?.value;
    const endDate = group.get('endDate')?.value;

    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      return { 'dateRangeInvalid': true };
    }
    return null;
  }

  applySearch(): void {
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchQuery);
    }
  }

  // Removed pagination methods as AG Grid handles it
  // updateTotalPages(): void {
  //   this.totalPages = Math.ceil(this.filteredPrograms.length / this.itemsPerPage) || 1;
  // }
  
  // get paginatedPrograms(): TrainingProgramWithNominations[] {
  //   const startIndex = (this.currentPage - 1) * this.itemsPerPage;
  //   return this.filteredPrograms.slice(startIndex, startIndex + this.itemsPerPage);
  // }
  
  // onPageChange(page: number): void {
  //   if (page >= 1 && page <= this.totalPages) {
  //     this.currentPage = page;
  //     window.scrollTo({ top: 0, behavior: 'smooth' });
  //   }
  // }

  private generateProgramCode(programName: string): string {
    if (!programName) return '';
    
    // Get first letter of each word and convert to uppercase
    const letters = programName
      .split(' ')
      .filter(word => word.length > 0)
      .map(word => word[0].toUpperCase())
      .join('');
    
    // Generate a 3-digit number (padded with leading zeros)
    const randomNum = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    
    return `${letters}${randomNum}`;
  }

  openAddModal(): void {
    if (!this.canEdit()) return; // Use the method here
    
    this.isEditMode = false;
    this.currentTraining = {
      programId: '',
      programName: '',
      programCode: '',
      startDate: new Date(),
      endDate: new Date(),
      venue: '',
      location: '',
      trainerName: '',
      status: 'Planned',
      seatsBooked: 0,
      maxSeats: 10,
      maxParticipants: 10,
      nominations: [],
      participants: [],
      orgId: '',
      categoryId: '',
      programType: 'In-House',
      deliveryMethod: 'In-Person',
      description: '',
      isActive: true
    } as unknown as TrainingProgramWithNominations;
    
    this.form.reset({
      programType: 'In-House',
      programCode: '',
      deliveryMethod: 'In-Person',
      durationHours: 8,
      costPerParticipant: 0,
      maxSeats: 20,
      isActive: true,
      status: 'Planned'
    });
    
    // Subscribe to program name changes to update the code
    this.form.get('programName')?.valueChanges.subscribe((name: string) => {
      if (name && !this.isEditMode) {
        const generatedCode = this.generateProgramCode(name);
        this.form.get('programCode')?.setValue(generatedCode, { emitEvent: false });
      }
    });
    
    this.modalRef = this.modalService.open(this.trainingModalRef, { size: 'lg' });
  }

  openEditModal(program: TrainingProgramWithNominations): void {
    if (!this.canEdit()) return; // Use the method here
    
    this.isEditMode = true;
    this.currentTraining = { ...program };
    
    this.form.patchValue({
      orgId: program.orgId,
      categoryId: program.categoryId,
      programName: program.programName,
      programCode: program.programCode,
      programType: program.programType,
      deliveryMethod: program.deliveryMethod,
      durationHours: program.durationHours,
      costPerParticipant: program.costPerParticipant,
      batchName: program.batchName || '',
      startDate: program.startDate,
      endDate: program.endDate,
      heldBy: program.heldBy,
      venue: program.venue,
      maxSeats: program.maxSeats,
      isActive: program.isActive
    });
    
    // Program code field is now editable in edit mode
    
    this.modalRef = this.modalService.open(this.trainingModalRef, { size: 'lg' });
  }

  openViewModal(program: TrainingProgramWithNominations): void {
    this.currentTraining = { ...program };
    this.modalService.open(this.viewTrainingModalRef, { size: 'lg' });
  }

  confirmDelete(programId: string): void {
    if (!this.canEdit()) return; // Use the method here
    
    Swal.fire({
      title: 'Are you sure?',
      text: 'You will not be able to recover this training program!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'No, keep it'
    }).then((result) => {
      if (result.isConfirmed) {
        this.trainingPrograms = this.trainingPrograms.filter(p => p.programId !== programId);
        this.rowData = this.rowData.filter(p => p.programId !== programId); // Update rowData for AG Grid
        
        Swal.fire(
          'Deleted!',
          'The training program has been deleted.',
          'success'
        );
        
        // Removed: this.updateTotalPages();
      }
    });
  }

  getStatusBadgeClass(isActiveOrStatus?: boolean | string | null): string {
    // Boolean-driven status (Active / Inactive)
    if (typeof isActiveOrStatus === 'boolean') {
      return isActiveOrStatus ? 'bg-neon-green text-dark' : 'bg-danger text-dark';
    }

    // String statuses (used for nominations and legacy program status)
    const status = (isActiveOrStatus || '').toString().trim().toLowerCase();
    if (!status) return 'bg-light text-dark';

    if (status === 'no nominations') {
      // Request: No Nominations text should be black for visibility
      return 'bg-light text-dark';
    }
    if (status === 'approved') {
      return 'bg-neon-green text-dark';
    }
    switch (status) {
      case 'completed':
        return 'bg-success';
      case 'in progress':
      case 'inprogress':
        return 'bg-warning';
      case 'planned':
      case 'scheduled':
        return 'bg-info';
      case 'cancelled':
      case 'rejected':
        return 'bg-danger';
      case 'pending':
        return 'bg-secondary';
      default:
        return 'bg-light text-dark';
    }
  }
  
  getProgressPercentage(program: TrainingProgramWithNominations): number {
    if (!program.maxSeats) return 0;
    return Math.min(100, Math.round(((program.seatsBooked || 0) / program.maxSeats) * 100));
  }
  
  isAtCapacity(program: TrainingProgramWithNominations): boolean {
    if (!program.maxSeats) return false;
    return (program.seatsBooked || 0) >= program.maxSeats;
  }

  saveTraining(): void {
    if (!this.canEdit()) return; // Use the method here
    
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const currentDate = new Date().toISOString();
    
    if (!this.isEditMode || !this.currentTraining?.programId) {
      const newProgram: Omit<TrainingProgram, 'programId' | 'seatsBooked' | 'createdDate' | 'modifiedDate'> = {
        orgId: this.form.value.orgId,
        categoryId: this.form.value.categoryId,
        programName: this.form.value.programName,
        programCode: this.form.value.programCode,
        programType: this.form.value.programType,
        deliveryMethod: this.form.value.deliveryMethod,
        durationHours: Number(this.form.value.durationHours),
        costPerParticipant: Number(this.form.value.costPerParticipant),
        batchName: this.form.value.batchName || '',
        startDate: this.form.value.startDate,
        endDate: this.form.value.endDate,
        heldBy: this.form.value.heldBy,
        venue: this.form.value.venue,
        maxSeats: Number(this.form.value.maxSeats),
        isActive: this.form.value.isActive
      };

      this.isLoading = true;
      this.trainingService.createProgram(newProgram)
        .pipe(finalize(() => this.isLoading = false))
        .subscribe({
          next: () => this.handleSaveSuccess('created'),
          error: (error) => this.handleSaveError(error)
        });
    } 
    else if (this.currentTraining?.programId) {
      const updatedProgram: TrainingProgram = {
        programId: this.currentTraining.programId,
        orgId: this.form.value.orgId,
        categoryId: this.form.value.categoryId,
        programName: this.form.value.programName,
        programCode: this.form.value.programCode,
        programType: this.form.value.programType,
        deliveryMethod: this.form.value.deliveryMethod,
        durationHours: Number(this.form.value.durationHours),
        costPerParticipant: Number(this.form.value.costPerParticipant),
        batchName: this.form.value.batchName || '',
        startDate: this.form.value.startDate,
        endDate: this.form.value.endDate,
        heldBy: this.form.value.heldBy,
        venue: this.form.value.venue,
        maxSeats: Number(this.form.value.maxSeats),
        isActive: this.form.value.isActive,
        seatsBooked: this.currentTraining.seatsBooked || 0,
        createdDate: this.currentTraining.createdDate || currentDate,
        modifiedDate: currentDate
      };

      this.isLoading = true;
      this.trainingService.updateProgram(updatedProgram)
        .pipe(finalize(() => this.isLoading = false))
        .subscribe({
          next: () => this.handleSaveSuccess('updated'),
          error: (error) => this.handleSaveError(error)
        });
    }
  }

  private handleSaveSuccess(action: 'created' | 'updated'): void {
    Swal.fire('Success', `Training program ${action} successfully`, 'success');
    this.loadTrainingPrograms(); // Reload programs to update AG Grid
    this.modalService.dismissAll();
  }

  private handleSaveError(error: any): void {
    console.error('Error saving training program:', error);
    const errorMessage = error.error?.message || 'Failed to save training program';
    Swal.fire('Error', errorMessage, 'error');
  }

  onSubmit(): void {
    this.saveTraining();
  }
}