import { Component, OnInit, OnDestroy, TemplateRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { NgbModal, NgbModalRef, NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { finalize } from 'rxjs/operators';
import { Observable } from 'rxjs';
import { DocumentTypeService, DocumentType } from '../../services/document-type.service';
import { DepartmentService } from '../../services/department.service';
import { Department } from '../../services/department.service';
import { AuthService } from '../../core/services/auth.service';
import Swal from 'sweetalert2';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community';
import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';

ModuleRegistry.registerModules([AllCommunityModule]);

// Import DocumentTypeService from the service file

// Component
@Component({
  selector: 'app-master-document',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgbModule, AgGridModule],
  templateUrl: './document-m.component.html',
  styleUrls: ['./document-m.component.scss']
})
export class DocumentMComponent implements OnInit, OnDestroy {
  @ViewChild('documentModal') documentModal!: TemplateRef<any>;

  // Data properties
  documentTypes: DocumentType[] = [];
  departments: Department[] = [];

  // UI State
  isEditMode = false;
  isLoading = false;
  isSubmitting = false;
  error: string | null = null;

  // AG Grid properties
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  
  rowData: DocumentType[] = [];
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

  // Search & Filters
  searchQuery = '';
  showFilters = false;
  selectedStatus: 'active' | 'inactive' | 'all' = 'all';

  // Form Controls
  documentForm: FormGroup;

  modalRef!: NgbModalRef;

  constructor(
    private modalService: NgbModal,
    private fb: FormBuilder,
    private documentTypeService: DocumentTypeService,
    private departmentService: DepartmentService,
    private authService: AuthService
  ) {
    this.documentForm = this.fb.group({
      id: [null],
      typeName: ['', [Validators.required, Validators.maxLength(100)]],
      deptId: ['', Validators.required],
      isActive: [true],
      createdBy: [this.authService.getCurrentUser()?.userId, Validators.required], // Set createdBy from current user
      // createdAt: [''], // Removed, will be set by backend
      // updatedAt: [''] // Removed, will be set by backend
    });

    // Load document types on init
  }

  ngOnInit(): void {
    console.log('Component initialized');
    this.initializeColumnDefs();
    this.loadDepartments();
    this.loadDocumentTypes();

    // Removed: Subscribe to typeName changes to auto-generate typeCode
    // this.documentForm.get('typeName')?.valueChanges.subscribe(name => {
    //   this.generateTypeCode(name);
    // });
  }

  private loadDepartments(): void {
    this.departmentService.getDepartments().subscribe({
      next: (response: any) => {
        this.departments = response.data || [];
      },
      error: (error) => {
        console.error('Error loading departments:', error);
        this.showErrorAlert('Failed to load departments');
      }
    });
  }

  private loadDocumentTypes(): void {
    console.log('Loading document types from API...');
    this.isLoading = true;
    
    this.documentTypeService.getAllDocumentTypes()
      .pipe(
        finalize(() => this.isLoading = false)
      )
      .subscribe({
        next: (data) => {
          console.log('API Response:', data);
          this.rowData = data;
          this.applyFilters(); // Apply filters after loading data
          console.log('Document types loaded:', this.rowData.length, 'items');
        },
        error: (error) => {
          console.error('Error loading document types:', error);
          this.showErrorAlert('Failed to load document types. Please try again later.');
        }
      });
    
    // Uncomment this when API is ready
    /*
    this.documentTypeService.getAllDocumentTypes()
      .pipe(finalize(() => {
        this.isLoading = false;
        console.log('Loading complete, isLoading set to false');
      }))
      .subscribe({
        next: (data: any) => {
          console.log('API Response:', data);
          if (data && Array.isArray(data)) {
            this.documentTypes = data;
            this.filteredDocumentTypes = [...this.documentTypes];
            this.totalItems = this.filteredDocumentTypes.length;
            this.updatePagination();
            console.log('Document types loaded:', this.documentTypes.length, 'items');
          } else {
            console.warn('Unexpected API response format:', data);
            this.showErrorAlert('Unexpected data format received');
          }
        },
        error: (error) => {
          this.error = 'Failed to load document types. Please try again later.';
          this.showErrorAlert('Failed to load document types');
          console.error('Error loading document types:', error);
        }
      });
    */
  }

  private updatePagination(): void {
    // AG Grid handles pagination automatically with rowData
  }

  // Open modal for adding a new document type
  openAddModal(): void {
    this.isEditMode = false;
    this.documentForm.reset({ 
      isActive: true,
      deptId: '',
      createdBy: this.authService.getCurrentUser()?.userId, // Set createdBy from current user
    });
    this.error = null;
    this.modalRef = this.modalService.open(this.documentModal, { 
      size: 'lg',
      backdrop: 'static',
      keyboard: false
    });
  }

  // Open modal for editing an existing document type
  editDocument(document: DocumentType): void {
    this.isEditMode = true;
    this.error = null;
    this.documentForm.patchValue({
      id: document.id,
      typeName: document.typeName,
      deptId: document.deptId,
      isActive: document.isActive,
      // createdBy is not patched here as it's typically immutable
    });
    this.modalRef = this.modalService.open(this.documentModal, {
      size: 'lg',
      backdrop: 'static',
      keyboard: false
    });
  }

  // Toggle filters visibility
  toggleFilters(event: Event): void {
    event.preventDefault();
    this.showFilters = !this.showFilters;
  }

  // Apply filters to the document types list
  applyFilters(): void {
    if (!this.gridApi) return;
    this.gridApi.setGridOption('quickFilterText', this.searchQuery);
  }

  // Toggle status filter
  toggleStatus(status: 'active' | 'inactive' | 'all'): void {
    this.selectedStatus = status;
    this.applyFilters(); // AG-Grid filters will handle this
  }

  // Get department name by ID
  getDepartmentName(deptId: string | undefined): string {
    if (!deptId) return 'Loading...';
    const dept = this.departments.find(d => d.dept_id === deptId);
    return dept ? dept.dept_name : 'Unknown';
  }

  // Clear all filters
  clearFilters(): void {
    this.searchQuery = '';
    this.selectedStatus = 'all';
    if (this.gridApi) {
      this.gridApi.setFilterModel(null);
      this.gridApi.setGridOption('quickFilterText', '');
    }
    this.applyFilters(); // To reset other filters if any
  }

  // Toggle document type status
  toggleDocumentStatus(id: string, currentStatus: boolean): void {
    const newStatus = !currentStatus;
    const doc = this.documentTypes.find(d => d.id === id);
    if (doc) {
      doc.isActive = newStatus;
      // Update the rowData for AG-Grid to reflect the status change
      const updatedRowData = this.rowData.map(row => 
        row.id === id ? { ...row, isActive: newStatus } : row
      );
      this.rowData = updatedRowData;
      this.applyFilters(); // Re-apply filters to update the view if needed
      // TODO: Call API to update the status in the backend
      console.log(`Document ${id} status changed to ${newStatus ? 'active' : 'inactive'}`);
    }
  }
  
  getStatusText(isActive: boolean): string {
    return isActive ? 'Active' : 'Inactive';
  }
  
  // Pagination methods
  // get totalPages(): number {
  //   return Math.ceil(this.totalItems / this.itemsPerPage);
  // }
  
  // get pages(): number[] {
  //   const pages: number[] = [];
  //   for (let i = 1; i <= this.totalPages; i++) {
  //     pages.push(i);
  //   }
  //   return pages;
  // }
  
  // goToPage(page: number): void {
  //   if (page >= 1 && page <= this.totalPages) {
  //     this.currentPage = page;
  //     this.updatePagination();
  //   }
  // }
  
  // onItemsPerPageChange(event: Event): void {
  //   const select = event.target as HTMLSelectElement;
  //   this.itemsPerPage = Number(select.value);
  //   this.currentPage = 1;
  //   this.updatePagination();
  // }

  confirmDelete(document: DocumentType): void {
    if (confirm(`Are you sure you want to delete "${document.typeName}"? This action cannot be undone.`)) {
      this.isLoading = true;
      this.documentTypeService.deleteDocumentType(document.id!)
        .pipe(finalize(() => this.isLoading = false))
        .subscribe({
          next: () => {
            this.showSuccessAlert('Document type deleted successfully');
            this.loadDocumentTypes();
          },
          error: (error) => {
            console.error('Error deleting document type:', error);
            this.showErrorAlert(error.error?.message || 'Failed to delete document type');
          }
        });
    }
  }

  ngOnDestroy(): void {
    if (this.modalRef) {
      this.modalRef.dismiss();
    }
    }

  // Submit form for adding/editing document type
  onSubmit(): void {
    if (this.documentForm.invalid) {
      console.log('Form is invalid. Errors:', this.documentForm.errors);
      console.log('Form controls status:', this.documentForm.controls);
      this.documentForm.markAllAsTouched();
      this.showErrorAlert('Please fill in all required fields.');
      return;
    }

    this.isSubmitting = true;
    this.error = null;

    const formValue = this.documentForm.value;
    const documentTypePayload = {
      typeName: formValue.typeName,
      deptId: formValue.deptId,
      isActive: formValue.isActive,
      createdBy: formValue.createdBy
    };
    console.log('Document Type Payload being sent:', documentTypePayload);

    if (this.isEditMode) {
      // Implement update logic here
      const documentId = this.documentForm.get('id')?.value;
      if (documentId) {
        this.documentTypeService.updateDocumentType(documentId, documentTypePayload)
          .pipe(finalize(() => this.isSubmitting = false))
          .subscribe({
            next: (response) => {
              this.showSuccessAlert('Document type updated successfully!');
              this.modalRef.close();
              this.loadDocumentTypes();
              console.log('Document updated successfully, toastr should appear.');
            },
            error: (error) => {
              console.error('Error updating document type:', error);
              this.error = error.error?.message || 'Failed to update document type.';
              this.showErrorAlert(this.error);
              console.log('Error updating document, toastr error should appear.', error);
            }
          });
      } else {
        this.showErrorAlert('Document ID is missing for update.');
        this.isSubmitting = false;
        console.log('Document ID missing for update.');
      }
    } else {
      this.documentTypeService.createDocumentType(documentTypePayload)
        .pipe(finalize(() => this.isSubmitting = false))
        .subscribe({
          next: (response) => {
            this.showSuccessAlert('Document type created successfully!');
            this.modalRef.close();
            this.loadDocumentTypes();
            console.log('Document created successfully, toastr should appear.');
          },
          error: (error) => {
            console.error('Error creating document type:', error);
            this.error = error.error?.message || 'Failed to create document type.';
            this.showErrorAlert(this.error);
            console.log('Error creating document, toastr error should appear.', error);
          }
        });
    }
  }

  private showSuccessAlert(message: string): void {
    Swal.fire({
      icon: 'success',
      title: 'Success!',
      text: message,
      showConfirmButton: false,
      timer: 1500
    });
  }

  private showErrorAlert(message: string): void {
    Swal.fire({
      icon: 'error',
      title: 'Error!',
      text: message,
      showConfirmButton: true
    });
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
  }

  onCellClicked(event: any): void {
    const clickedElement = event.event.target.closest('[data-action]');
    if (!clickedElement) {
      return;
    }
    const action = clickedElement.getAttribute('data-action');
    const document = event.data as DocumentType;
    
    if (action === 'edit') {
      this.editDocument(document);
    } else if (action === 'delete') {
      this.confirmDelete(document);
    }
  }

  initializeColumnDefs(): void {
    this.columnDefs = [
      {
        headerName: 'Document Type',
        field: 'typeName',
        sortable: true,
        filter: true,
        flex: 1,
        minWidth: 150,
        cellRenderer: (params: any) => {
          return `
            <div class="document-name">
              <i class="ti ti-file-text document-icon"></i>
              <span title="${params.value}">${params.value}</span>
            </div>
          `;
        }
      },
      {
        headerName: 'Department',
        field: 'deptId',
        sortable: true,
        filter: true,
        width: 150,
        valueFormatter: (params: any) => this.getDepartmentName(params.value)
      },
      {
        headerName: 'Status',
        field: 'isActive',
        sortable: true,
        filter: true,
        width: 100,
        cellRenderer: (params: any) => {
          const isActive = params.value;
          const badgeClass = isActive ? 'bg-success' : 'bg-secondary';
          const text = isActive ? 'Active' : 'Inactive';
          return `<span class="badge ${badgeClass}">${text}</span>`;
        }
      },
      {
        headerName: 'Created At',
        field: 'createdAt',
        sortable: true,
        filter: true,
        width: 150,
        valueFormatter: (params: any) => params.value ? new Date(params.value).toLocaleDateString() : 'N/A'
      },
      {
        headerName: 'Actions',
        field: 'actions',
        sortable: false,
        filter: false,
        width: 120,
        pinned: 'right',
        cellRenderer: (params: any) => {
          return `
            <div class="action-buttons">
              <button class="btn btn-sm btn-info edit-btn" 
                      data-action="edit" 
                      title="Edit Document">
                <i class="ti ti-edit"></i>
              </button>
              <button class="btn btn-sm btn-danger delete-btn" 
                      data-action="delete" 
                      title="Delete Document">
                <i class="ti ti-trash"></i>
              </button>
            </div>
          `;
        }
      }
    ];
  }
}