import { Component, OnInit, ViewChild, TemplateRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { NgbModal, NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { JobPositionService, Position} from '../../services/job-position.service';
import { finalize } from 'rxjs/operators';
import { HttpClientModule } from '@angular/common/http';
import { RouterModule } from '@angular/router';
import Swal from 'sweetalert2';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community';


@Component({
  selector: 'app-job-position',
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
  providers: [JobPositionService],
  templateUrl: './job-position.component.html',
  styleUrls: ['./job-position.component.scss']
})
export class JobPositionComponent implements OnInit {
  positions: Position[] = [];
  filteredPositions: Position[] = [];
  organizations: any[] = [];
  grades: any[] = [];
  isLoading = false;
  isOrgLoading = true;
  isEditing = false;
  isFilterOpen = false;

  // Filter options
  filterOptions = {
    grades: new Set<string>(),
    positionNames: new Set<string>(),
    selectedGrades: new Set<string>(),
    selectedPositionNames: new Set<string>()
  };

  // Show all toggle states for filter dropdowns
  showAllPositionNames = false;
  showAllGrades = false;

  // Track expanded/collapsed state of filter sections
  filterSections = {
    positionNames: true,
    grades: true
  };

  // Error handling
  errorMessage: string | null = null;

  // Search term
  searchTerm = '';

  // Pagination properties removed as AG Grid handles this
  // currentPage = 1;
  // itemsPerPage = 10;

  currentPositionId: string | null = null;
  modalRef: any;
  positionForm: FormGroup;
  orgId: string | null = null;

  // AG Grid properties
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  
  rowData: Position[] = [];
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

  @ViewChild('positionModal') positionModalRef!: TemplateRef<any>; // Add ViewChild for the modal

  constructor(
    private fb: FormBuilder,
    private modalService: NgbModal,
    private jobPositionService: JobPositionService
  ) {
    this.positionForm = this.fb.group({
      orgId: [{value: this.orgId, disabled: false}, Validators.required],
      positionName: ['', [Validators.required, Validators.minLength(3)]],
      positionCode: [{value: '', disabled: true}],
      gradeId: ['', Validators.required],
      skillRequirements: ['', Validators.required],
      reportingManagerPosition: [''],
      jobDescription: ['', Validators.required]
    });
  }

  ngOnInit(): void {
    this.initializeColumnDefs();
    this.loadPositions();
    this.loadOrganizations();
  }

  loadOrganizations(): void {
    this.isOrgLoading = true;
    this.jobPositionService.getOrganizations().subscribe({
      next: (orgs) => {

        this.organizations = Array.isArray(orgs) ? orgs : [];

        if (this.organizations.length > 0) {
          // Make sure we're using the raw orgId without any prefixes
          this.orgId = this.organizations[0].orgId;
          // Update the form control with just the orgId
          this.positionForm.patchValue({ orgId: this.orgId });
          // Load grades for the first organization
          this.loadGrades();
        }


      },
      error: (error) => {

        this.organizations = [];
        this.isOrgLoading = false;
      },
      complete: () => {
        this.isOrgLoading = false;
      }
    });
  }

  onOrganizationChange(event: Event): void {
    const selectElement = event.target as HTMLSelectElement;
    // Get the selected option
    const selectedOption = selectElement.options[selectElement.selectedIndex];
    // Get the raw value (which might include the display text)
    const rawValue = selectedOption.value;

    // Extract just the UUID part (handle the case where it's in format "1: uuid")
    const newOrgId = rawValue.includes(':')
      ? rawValue.split(':')[1].trim()
      : rawValue;

    // Only proceed if the organization actually changed
    if (newOrgId === this.orgId) {
      return;
    }

    this.orgId = newOrgId;

    // Reset the grade selection when organization changes
    this.positionForm.patchValue({
      gradeId: ''
    });

    if (this.orgId && this.orgId !== 'null') {
      this.loadGrades();
    } else {
      this.grades = [];
      this.orgId = null;
    }
  }

  loadGrades(): void {
    if (!this.orgId) {

      this.grades = [];
      return;
    }


    this.jobPositionService.getGrades(this.orgId).subscribe({
      next: (grades: any) => {

        this.grades = Array.isArray(grades) ? grades : [];

      },
      error: (error) => {

        this.grades = [];
      },
      complete: () => {

      }
    });
  }

  initializeFilterOptions(): void {
    this.filterOptions.grades = new Set();
    this.filterOptions.positionNames = new Set();

    this.positions.forEach(position => {
      if (position.gradeName) this.filterOptions.grades.add(position.gradeName);
      if (position.positionName) this.filterOptions.positionNames.add(position.positionName);
    });
  }

  toggleFilter(): void {
    this.isFilterOpen = !this.isFilterOpen;
    if (this.isFilterOpen) {
      this.initializeFilterOptions();
    }
  }

  toggleFilterSection(section: 'positionNames' | 'grades'): void {
    this.filterSections[section] = !this.filterSections[section];
  }

  toggleFilterOption(type: 'grades' | 'positionNames', value: string): void {
    const selectedSet = this.filterOptions[`selected${type.charAt(0).toUpperCase() + type.slice(1)}` as keyof typeof this.filterOptions] as Set<string>;

    if (selectedSet.has(value)) {
      selectedSet.delete(value);
    } else {
      selectedSet.add(value);
    }

    this.applyFilters();
  }

  toggleShowAll(type: 'grades' | 'positionNames'): void {
    if (type === 'grades') {
      this.showAllGrades = !this.showAllGrades;
    } else if (type === 'positionNames') {
      this.showAllPositionNames = !this.showAllPositionNames;
    }
  }

  isSelected(set: Set<string>, value: string): boolean {
    return set.has(value);
  }

  setToArray(set: Set<string>): string[] {
    return Array.from(set);
  }

  isFilterActive(): boolean {
    return this.filterOptions.selectedGrades.size > 0 ||
           this.filterOptions.selectedPositionNames.size > 0;
  }

  clearFilters(): void {
    this.filterOptions.selectedGrades.clear();
    this.filterOptions.selectedPositionNames.clear();
    this.applyFilters();
  }

  applyFilters(): void {
    if (!this.gridApi) return;

    // Apply quick filter for search term
    this.gridApi.setGridOption('quickFilterText', this.searchTerm);

    // For other filters, re-filter the original data and set it as new rowData
    let filteredData = this.positions.filter(position => {
      const matchesGrade = this.filterOptions.selectedGrades.size === 0 ||
                         (position.gradeName && this.filterOptions.selectedGrades.has(position.gradeName));

      const matchesPosition = this.filterOptions.selectedPositionNames.size === 0 ||
                            (position.positionName && this.filterOptions.selectedPositionNames.has(position.positionName));
      return matchesGrade && matchesPosition;
    });
    this.rowData = filteredData; // Update rowData with filtered data before quick filter
  }

  // Removed manual pagination properties and methods
  // get totalPages(): number {
  //   return Math.ceil(this.filteredPositions.length / this.itemsPerPage);
  // }
  // get paginatedPositions(): Position[] {
  //   const startIndex = (this.currentPage - 1) * this.itemsPerPage;
  //   return this.filteredPositions.slice(startIndex, startIndex + this.itemsPerPage);
  // }
  // changePage(page: number): void {
  //   if (page >= 1 && page <= this.totalPages) {
  //     this.currentPage = page;
  //   }
  // }
  // getPages(): number[] {
  //   const pages: number[] = [];
  //   const maxPages = 5; 
  //   if (this.totalPages <= maxPages) {
  //     for (let i = 1; i <= this.totalPages; i++) {
  //       pages.push(i);
  //     }
  //   } else {
  //     pages.push(1);
  //     let start = Math.max(2, this.currentPage - 1);
  //     let end = Math.min(this.totalPages - 1, this.currentPage + 1);
  //     if (this.currentPage <= 3) {
  //       end = 3;
  //     } else if (this.currentPage >= this.totalPages - 2) {
  //       start = this.totalPages - 2;
  //     }
  //     if (start > 2) {
  //       pages.push(-1); 
  //     }
  //     for (let i = start; i <= end; i++) {
  //       if (i > 1 && i < this.totalPages) {
  //         pages.push(i);
  //       }
  //     }
  //     if (end < this.totalPages - 1) {
  //       pages.push(-1); 
  //     }
  //     if (this.totalPages > 1) {
  //       pages.push(this.totalPages);
  //     }
  //   }
  //   return pages;
  // }

  private loadPositions(): void {
    this.isLoading = true;
    this.jobPositionService.getPositions()
      .pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: (response: any) => {
          if (Array.isArray(response)) {
            this.positions = response;
          } else if (response && Array.isArray(response.data)) {
            this.positions = response.data;
          } else {
            this.positions = [];
          }
          this.rowData = [...this.positions]; // Set rowData for AG Grid
          this.applyFilters(); // Apply any active filters to the new data
        },
        error: (error) => {

          this.positions = [];
          this.rowData = []; // Set rowData for AG Grid
        }
      });
  }

  openAddModal(modal: any): void {
    this.isEditing = false;
    this.currentPositionId = null;
    this.positionForm.reset();
    this.positionForm.get('positionCode')?.disable();
    this.modalRef = this.modalService.open(modal, { 
      centered: true,
      size: 'lg',
      backdrop: 'static',
      keyboard: false
    });
  }

  openEditModal(position: Position): void {
    this.isEditing = true;
    this.currentPositionId = position.positionId;
    this.orgId = position.orgId; // Ensure orgId is set for loading grades
    this.loadGrades(); // Load grades for the selected organization
    this.positionForm.patchValue({
      orgId: position.orgId,
      positionName: position.positionName,
      positionCode: position.positionCode,
      gradeId: position.gradeId,
      skillRequirements: position.skillRequirements,
      reportingManagerPosition: position.reportingManagerPosition,
      jobDescription: position.jobDescription
    });
    this.positionForm.get('positionCode')?.enable();
    this.modalRef = this.modalService.open(this.positionModalRef, { // Use ViewChild reference
      centered: true,
      size: 'lg',
      backdrop: 'static',
      keyboard: false
    });
  }

  private generatePositionCode(positionName: string): string {
    if (!positionName) return '';
    
    // Special case for Sales Executive
    if (positionName.toLowerCase() === 'sales executive') {
      return 'SE';
    }
    
    // Remove special characters and split into words
    const words = positionName.replace(/[^a-zA-Z0-9 ]/g, '').split(' ').filter(word => word.length > 0);
    
    // Take first letter of each word and join
    let code = words.map(word => word[0].toUpperCase()).join('');
    
    // If the code is longer than 8 characters, truncate it
    if (code.length > 8) {
      code = code.substring(0, 8);
    }
    
    // If the code is empty (unlikely), use a default
    if (!code) {
      code = 'POS' + Math.floor(1000 + Math.random() * 9000);
    }
    
    return code;
  }

  savePosition(): void {
    if (this.positionForm.invalid) {
      Object.values(this.positionForm.controls).forEach(control => {
        control.markAsTouched();
      });
      return;
    }

    const formValue = this.positionForm.getRawValue();
    
    // Generate position code from position name if adding new position
    const positionCode = this.isEditing && formValue.positionCode 
      ? formValue.positionCode 
      : this.generatePositionCode(formValue.positionName);
    
    const positionData = {
      orgId: formValue.orgId,
      positionName: formValue.positionName,
      positionCode: positionCode,
      gradeId: formValue.gradeId,
      skillRequirements: formValue.skillRequirements,
      reportingManagerPosition: formValue.reportingManagerPosition,
      jobDescription: formValue.jobDescription,
      successionPlanning: formValue.successionPlanning || '' // Add default empty string if not provided
    };

    const isEdit = this.isEditing && this.currentPositionId;
    const operation = isEdit
      ? this.jobPositionService.updatePosition(this.currentPositionId, positionData)
      : this.jobPositionService.createPosition(positionData);

    // Show loading indicator
    Swal.fire({
      title: isEdit ? 'Updating Position...' : 'Creating Position...',
      text: 'Please wait',
      allowOutsideClick: false,
      didOpen: () => {
        const popup = Swal.getPopup();
        if (popup) {
          const button = popup.querySelector('button');
          if (button) {
            Swal.showLoading(button);
          }
        }
      }
    });

    operation.subscribe({
      next: () => {
        // Close the modal first
        if (this.modalRef) {
          this.modalRef.close();
          this.modalRef = null;
        }
        
        // Show success message
        Swal.fire({
          title: isEdit ? 'Success!' : 'Created!',
          text: isEdit ? 'Position has been updated.' : 'New position has been created.',
          icon: 'success',
          showConfirmButton: false,
          timer: 1500
        }).then(() => {
          this.loadPositions();
        });
      },
      error: (error) => {
        Swal.fire({
          title: 'Error!',
          text: error.error?.message || 'An error occurred while saving the position.',
          icon: 'error',
          confirmButtonText: 'OK'
        });
      }
    });
  }

  closeModal(): void {
    if (this.modalRef) {
      this.modalRef.close();
      this.modalRef = null;
    }
  }

  viewPosition(position: Position): void {
    Swal.fire({
      title: position.positionName,
      html: `
        <div class="text-start">
          <p><strong>Position Code:</strong> ${position.positionCode || 'N/A'}</p>
          <p><strong>Grade:</strong> ${position.gradeName || position.gradeId || 'N/A'}</p>
          <p><strong>Skills:</strong> ${position.skillRequirements || 'N/A'}</p>
          <p><strong>Job Description:</strong> ${position.jobDescription || 'N/A'}</p>
          ${position.successionPlanning ? `<p><strong>Succession Planning:</strong> ${position.successionPlanning}</p>` : ''}
        </div>
      `,
      icon: 'info',
      confirmButtonText: 'Close',
      width: '600px'
    });
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.rowData = this.positions; // Set initial rowData
  }

  onCellClicked(event: any): void {
    const target = event.event.target as HTMLElement;
    const actionButton = target.closest('.action-buttons button');

    if (actionButton) {
      const action = actionButton.getAttribute('data-action');
      const position = event.data as Position;
      
      if (action === 'view') {
        this.viewPosition(position);
      } else if (action === 'edit') {
        this.openEditModal(position); // Pass null for modal as it's dynamically fetched
      } else if (action === 'delete') {
        // Implement delete functionality if needed
        // For now, let's just show a sweet alert
        Swal.fire('Delete', `Delete ${position.positionName}? (Not implemented yet)`, 'info');
      }
    }
  }

  initializeColumnDefs(): void {
    this.columnDefs = [
      {
        headerName: 'Organization',
        field: 'orgName',
        sortable: true,
        filter: true,
        width: 150
      },
      {
        headerName: 'Position Name',
        field: 'positionName',
        sortable: true,
        filter: true,
        flex: 1,
        minWidth: 180
      },
      {
        headerName: 'Position Code',
        field: 'positionCode',
        sortable: true,
        filter: true,
        width: 130
      },
      {
        headerName: 'Grade',
        field: 'gradeName',
        sortable: true,
        filter: true,
        width: 150
      },
      {
        headerName: 'Skills',
        field: 'skillRequirements',
        sortable: true,
        filter: true,
        width: 200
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
                      title="Edit Position">
                <i class="bi bi-pencil"></i>
              </button>
              <button class="btn btn-sm btn-danger delete-btn" 
                      data-action="delete" 
                      title="Delete Position">
                <i class="bi bi-trash"></i>
              </button>
            </div>
          `;
        }
      }
    ];
  }
}
