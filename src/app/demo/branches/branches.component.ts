// branch.component.ts
import { Component, OnInit, ViewChild, TemplateRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { NgbModal, NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { BranchesService,Branch} from '../../services/branches.service';
import { finalize } from 'rxjs/operators';
import { HttpClientModule } from '@angular/common/http';
import { RouterModule } from '@angular/router';
import Swal from 'sweetalert2';
import { OrganizationService, Organization } from '../../services/organization.service';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';


// Register AG Grid modules
// ModuleRegistry.registerModules([AllCommunityModule]); // Removed as it's globally registered


@Component({
  selector: 'app-branches',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    NgbModule,
    HttpClientModule,
    FormsModule,
    RouterModule,
    AgGridModule
  ],
  providers: [BranchesService],
  templateUrl: './branches.component.html',
  styleUrls: ['./branches.component.scss']
})
export class BranchesComponent implements OnInit {
  branches: Branch[] = [];
  filteredBranches: Branch[] = [];
  isLoading = false;
  isEditing = false;
  isFilterOpen = false;
  organizations: Organization[] = [];

  // Filter options
  filterOptions = {
    dzongkhags: new Set<string>(),
    thromdes: new Set<string>(),
    statuses: new Set<string>(),
    selectedDzongkhags: new Set<string>(),
    selectedThromdes: new Set<string>(),
    selectedStatuses: new Set<string>()
  };

  // Show all toggle states for filter dropdowns
  showAllDzongkhags = false;
  showAllThromdes = false;

  // Search term
  searchTerm = '';

  // Pagination - to be removed, AG Grid will handle this
  // currentPage = 1;
  // itemsPerPage = 10;

  currentBranchId: string | null = null;
  currentOrganizationName: string = '';
  modalRef: any; // This will hold the NgbModalRef
  branchForm: FormGroup;

  // AG Grid properties
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  
  @ViewChild('branchModal') branchModalRef!: TemplateRef<any>; // Add ViewChild for the modal template

  rowData: Branch[] = [];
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
    private fb: FormBuilder,
    private modalService: NgbModal,
    private branchesService: BranchesService,
    private organizationService: OrganizationService
  ) {
    this.branchForm = this.fb.group({
      orgId: ['', Validators.required],
      branchName: ['', [Validators.required, Validators.minLength(3)]],
      branchCode: ['', [Validators.required, Validators.pattern('^[A-Za-z0-9-]+$')]],
      dzongkhag: ['', Validators.required],
      thromde: ['', Validators.required],
      operationalStatus: [true, Validators.required]
    });

    // Subscribe to branchName changes to auto-generate branch code
    this.branchForm.get('branchName')?.valueChanges.subscribe(name => {
      if (name && !this.isEditing) {
        const generatedCode = this.generateBranchCode(name);
        this.branchForm.get('branchCode')?.setValue(generatedCode, { emitEvent: false });
      }
    });
  }

  ngOnInit(): void {
    this.initializeColumnDefs();
    this.loadOrganizations();
    this.loadBranches();
  }
  
  loadOrganizations(): void {
    this.organizationService.getOrganizations().subscribe({
      next: (orgs) => {
        this.organizations = orgs;
      },
      error: (error) => {
        console.error('Failed to load organizations', error);
      }
    });
  }

  initializeFilterOptions(): void {
    this.filterOptions.dzongkhags = new Set();
    this.filterOptions.thromdes = new Set();
    this.filterOptions.statuses = new Set(['Active', 'Inactive']);

    this.branches.forEach(branch => {
      if (branch.dzongkhag) this.filterOptions.dzongkhags.add(branch.dzongkhag);
      if (branch.thromde) this.filterOptions.thromdes.add(branch.thromde);
    });
  }

  toggleFilter(): void {
    this.isFilterOpen = !this.isFilterOpen;
    if (this.isFilterOpen) {
      this.initializeFilterOptions();
    }
  }

  toggleFilterOption(type: 'dzongkhags' | 'thromdes' | 'statuses', value: string): void {
    const selectedSet = this.filterOptions[`selected${type.charAt(0).toUpperCase() + type.slice(1)}` as keyof typeof this.filterOptions] as Set<string>;

    if (selectedSet.has(value)) {
      selectedSet.delete(value);
    } else {
      selectedSet.add(value);
    }

    this.applyFilters();
  }

  toggleShowAll(type: 'dzongkhags' | 'thromdes'): void {
    if (type === 'dzongkhags') {
      this.showAllDzongkhags = !this.showAllDzongkhags;
    } else if (type === 'thromdes') {
      this.showAllThromdes = !this.showAllThromdes;
    }
  }

  isSelected(set: Set<string>, value: string): boolean {
    return set.has(value);
  }

  setToArray(set: Set<string>): string[] {
    return Array.from(set);
  }

  isFilterActive(): boolean {
    return this.filterOptions.selectedDzongkhags.size > 0 ||
           this.filterOptions.selectedThromdes.size > 0 ||
           this.filterOptions.selectedStatuses.size > 0;
  }

  clearFilters(): void {
    this.filterOptions.selectedDzongkhags.clear();
    this.filterOptions.selectedThromdes.clear();
    this.filterOptions.selectedStatuses.clear();
    this.applyFilters();
  }

  applyFilters(): void {
    if (!this.gridApi) return;

    // Apply quick filter for search term
    this.gridApi.setGridOption('quickFilterText', this.searchTerm);

    // For other filters, re-filter the original data and set it as new rowData
    let filteredData = this.branches.filter(branch => {
      const matchesDzongkhag = this.filterOptions.selectedDzongkhags.size === 0 ||
                             (branch.dzongkhag && this.filterOptions.selectedDzongkhags.has(branch.dzongkhag));

      const matchesThromde = this.filterOptions.selectedThromdes.size === 0 ||
                           (branch.thromde && this.filterOptions.selectedThromdes.has(branch.thromde));

      const matchesStatus = this.filterOptions.selectedStatuses.size === 0 ||
                          (this.filterOptions.selectedStatuses.has(branch.operationalStatus ? 'Active' : 'Inactive'));

      return matchesDzongkhag && matchesThromde && matchesStatus;
    });
    this.rowData = filteredData; // Update rowData with filtered data before quick filter

    // Removed manual pagination logic
    // this.currentPage = 1;
  }

  // Removed manual pagination properties and methods
  // get totalPages(): number {
  //   return Math.ceil(this.filteredBranches.length / this.itemsPerPage);
  // }
  // get paginatedBranches(): Branch[] {
  //   const startIndex = (this.currentPage - 1) * this.itemsPerPage;
  //   return this.filteredBranches.slice(startIndex, startIndex + this.itemsPerPage);
  // }
  // changePage(page: number): void {
  //   if (page >= 1 && page <= this.totalPages) {
  //     this.currentPage = page;
  //   }
  // }

  private loadBranches(): void {
    this.isLoading = true;
    this.branchesService.getBranches()
      .pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: (branches) => {
          this.branches = branches;
          this.rowData = [...branches]; // Set rowData for AG Grid
          this.applyFilters(); // Apply filters initially after data is loaded
        },
        error: (error) => {
          this.branches = [];
          this.rowData = []; // Set rowData for AG Grid
          Swal.fire({
            icon: 'error',
            title: 'Error',
            text: 'Failed to load branches. Please try again.',
            confirmButtonText: 'OK'
          });
        }
      });
  }

  // Generate branch code from name (first letter of each word, uppercase, max 4 letters)
  private generateBranchCode(name: string): string {
    if (!name) return '';
    
    // Special case for 'thipphu main branch'
    if (name.toLowerCase().includes('thipphu') && name.toLowerCase().includes('main')) {
      return 'THMB';
    }
    
    // For other names, take first letter of each word, up to 4 letters total
    const words = name.split(/\s+/);
    
    // If exactly 2 words, take first letter of each
    if (words.length === 2) {
      return words.map(word => word[0]?.toUpperCase() || '').join('');
    }
    
    // For other cases, take first letter of each word, up to 4 letters
    let code = '';
    for (const word of words) {
      if (code.length >= 4) break;
      if (word.length > 0) {
        code += word[0].toUpperCase();
      }
    }
    
    return code;
  }

  openAddModal(modal: TemplateRef<any>): void {
    this.isEditing = false;
    this.currentBranchId = null;
    this.branchForm.reset({ operationalStatus: true });
    
    // Set up branch name change subscription for new branches
    const branchNameControl = this.branchForm.get('branchName');
    const branchCodeControl = this.branchForm.get('branchCode');
    
    if (branchNameControl && branchCodeControl) {
      // Unsubscribe from any existing subscriptions
      if (this['branchNameSubscription']) {
        this['branchNameSubscription'].unsubscribe();
      }
      
      // Subscribe to branch name changes
      this['branchNameSubscription'] = branchNameControl.valueChanges.subscribe((name: string) => {
        if (name && !this.isEditing) {
          const generatedCode = this.generateBranchCode(name);
          branchCodeControl.setValue(generatedCode, { emitEvent: false });
        }
      });
    }
    
    this.modalRef = this.modalService.open(modal, { 
      centered: true,
      size: 'lg',
      backdrop: 'static',
      keyboard: false
    });
    
    // Prevent initial animation that causes resizing
    const modalElement = document.querySelector('.modal-dialog');
    if (modalElement) {
      modalElement.classList.add('modal-dialog-initialized');
    }
  }

  openEditModal(branch: Branch): void {
    this.isEditing = true;
    this.currentBranchId = branch.branchId;
    this.currentOrganizationName = branch.organizationName || '';
    
    // Unsubscribe from branch name changes when editing
    if (this['branchNameSubscription']) {
      this['branchNameSubscription'].unsubscribe();
    }

    // Fetch the full branch details to ensure orgId is present
    this.branchesService.getBranch(branch.branchId).subscribe({
      next: (fullBranch) => {
        this.branchForm.patchValue({
          orgId: fullBranch.orgId,
          branchName: fullBranch.branchName,
          branchCode: fullBranch.branchCode,
          dzongkhag: fullBranch.dzongkhag,
          thromde: fullBranch.thromde,
          operationalStatus: fullBranch.operationalStatus
        });
      },
      error: (error) => {
        console.error('Failed to load full branch details for editing', error);
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to load branch details. Please try again.',
          confirmButtonText: 'OK'
        });
        this.closeModal();
      }
    });
    
    this.modalRef = this.modalService.open(this.branchModalRef, { 
      centered: true,
      size: 'lg',
      backdrop: 'static',
      keyboard: false
    });
    
    // Prevent initial animation that causes resizing
    const modalElement = document.querySelector('.modal-dialog');
    if (modalElement) {
      modalElement.classList.add('modal-dialog-initialized');
    }
  }
  saveBranch(): void {
    if (this.branchForm.invalid) {
      Object.values(this.branchForm.controls).forEach(control => {
        control.markAsTouched();
      });
      return;
    }
  
    const formValue = this.branchForm.getRawValue();
    const branchData = {
      orgId: formValue.orgId,
      branchName: formValue.branchName,
      branchCode: formValue.branchCode,
      dzongkhag: formValue.dzongkhag,
      thromde: formValue.thromde,
      operationalStatus: formValue.operationalStatus
    };
  

    const isEdit = this.isEditing && this.currentBranchId;
    const operation = isEdit
      ? this.branchesService.updateBranch(this.currentBranchId, branchData)
      : this.branchesService.createBranch(branchData);

    Swal.fire({
      title: isEdit ? 'Updating Branch...' : 'Creating Branch...',
      text: 'Please wait',
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    operation.subscribe({
      next: () => {
        Swal.fire({
          icon: 'success',
          title: isEdit ? 'Updated!' : 'Created!',
          text: `Branch has been ${isEdit ? 'updated' : 'created'} successfully.`,
          timer: 1500,
          showConfirmButton: false
        });
        this.loadBranches();
        this.closeModal();
      },
      error: (error) => {
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: `Failed to ${isEdit ? 'update' : 'create'} branch. ${error?.error?.message || 'Please try again.'}`,
          confirmButtonText: 'OK'
        });
      }
    });
  }

  closeModal(): void {
    // Unsubscribe from branch name changes when closing modal
    if (this['branchNameSubscription']) {
      this['branchNameSubscription'].unsubscribe();
    }
    
    if (this.modalRef) {
      this.modalRef.close();
      this.modalRef = null;
    }
  }

  viewBranch(branch: Branch): void {
    Swal.fire({
      title: branch.branchName,
      html: `
        <div class="text-start">
          <p><strong>Organization:</strong> ${branch.organizationName || 'N/A'}</p>
          <p><strong>Branch Code:</strong> ${branch.branchCode || 'N/A'}</p>
          <p><strong>Dzongkhag:</strong> ${branch.dzongkhag || 'N/A'}</p>
          <p><strong>Thromde:</strong> ${branch.thromde || 'N/A'}</p>
          <p><strong>Status:</strong> ${branch.operationalStatus ? 'Active' : 'Inactive'}</p>
        </div>
      `,
      icon: 'info',
      confirmButtonText: 'Close',
      width: '600px'
    });
  }

  deleteBranch(branch: Branch): void {
    Swal.fire({
      title: 'Delete Branch',
      text: `Are you sure you want to delete ${branch.branchName}? This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'Cancel'
    }).then((result) => {
      if (result.isConfirmed) {
        this.branchesService.deleteBranch(branch.branchId).subscribe({
          next: () => {
            Swal.fire(
              'Deleted!',
              'The branch has been deleted successfully.',
              'success'
            );
            this.loadBranches();
          },
          error: (error) => {
            Swal.fire(
              'Error',
              'Failed to delete branch. Please try again.',
              'error'
            );
            console.error('Error deleting branch:', error);
          }
        });
      }
    });
  }
  
  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.rowData = this.branches; // Set initial rowData
  }

  onCellClicked(event: any): void {
    const target = event.event.target as HTMLElement;
    const actionButton = target.closest('.action-buttons button');
    const branch = event.data as Branch;
    
    if (actionButton) {
      const action = actionButton.getAttribute('data-action');
      
      if (action === 'view') {
        this.viewBranch(branch);
      } else if (action === 'edit') {
        this.openEditModal(branch);
      } else if (action === 'delete') {
        this.deleteBranch(branch);
      }
    }
  }

  initializeColumnDefs(): void {
    this.columnDefs = [
      {
        headerName: 'Branch Name',
        field: 'branchName',
        sortable: true,
        filter: true,
        flex: 1,
        minWidth: 180
      },
      {
        headerName: 'Branch Code',
        field: 'branchCode',
        sortable: true,
        filter: true,
        width: 130
      },
      {
        headerName: 'Organization',
        field: 'organizationName',
        sortable: true,
        filter: true,
        width: 180
      },
      {
        headerName: 'Dzongkhag',
        field: 'dzongkhag',
        sortable: true,
        filter: true,
        width: 150
      },
      {
        headerName: 'Thromde',
        field: 'thromde',
        sortable: true,
        filter: true,
        width: 150
      },
      {
        headerName: 'Status',
        field: 'operationalStatus',
        sortable: true,
        filter: true,
        width: 100,
        cellRenderer: (params: any) => {
          const status = params.value;
          const badgeClass = status ? 'bg-success' : 'bg-secondary';
          const text = status ? 'Active' : 'Inactive';
          return `<span class="badge ${badgeClass}">${text}</span>`;
        }
      },
      {
        headerName: 'Actions',
        field: 'actions',
        sortable: false,
        filter: false,
        width: 150,
        pinned: 'right',
        cellRenderer: (params: any) => {
          return `
            <div class="action-buttons">
              <button class="btn btn-sm btn-primary edit-btn" 
                      data-action="view" 
                      title="View Details">
                <i class="bi bi-eye"></i>
              </button>
              <button class="btn btn-sm btn-info edit-btn" 
                      data-action="edit" 
                      title="Edit Branch">
                <i class="bi bi-pencil"></i>
              </button>
              <button class="btn btn-sm btn-danger delete-btn" 
                      data-action="delete" 
                      title="Delete Branch">
                <i class="bi bi-trash"></i>
              </button>
            </div>
          `;
        }
      }
    ];
  }
}