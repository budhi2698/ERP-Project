import { Component, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { HttpClient } from '@angular/common/http';
import { EmployeeTransferService } from '../../../services/employee-transfer.service';
import { environment } from '../../../../environments/environment';
import Swal from 'sweetalert2';
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community';

interface Transfer {
  id?: string;
  employeeName: string;
  employeeId: string;
  currentDepartment: string;
  newDepartment: string;
  transferDate: string;
  transferType: 'Permanent' | 'Temporary' | 'Lateral' | 'Promotion' | string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Completed';
  effectiveDate?: string;
  reason?: string;
  notes?: string;
  approvedBy?: string;
  approvedDate?: string;
}

interface TransferType {
  transferTypeId: string;
  orgId: string;
  transferName: string;
  transferCode: string;
  category: string;
  requiresConsent: boolean;
  hasProbation: boolean;
  probationDays: number;
  createdDate: string;
}

@Component({
  selector: 'app-transfer-types',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    NgbModule,
    AgGridModule // Add AgGridModule here
  ],
  templateUrl: './emp-type.component.html',
  styleUrls: ['./emp-type.component.scss']
})
export class EmpTypeComponent implements OnInit {
  // Data
  transfers: Transfer[] = [];
  filteredTransfers: Transfer[] = [];
  currentTransfer: Transfer | null = null;
  transferTypes: TransferType[] = [];
  filteredTransferTypes: TransferType[] = [];
  organizations: any[] = [];
  searchQuery: string = '';
  currentPage: number = 1;
  itemsPerPage: number = 10;
  totalItems: number = 0;
  totalPages: number = 1;
  pages: number[] = [];
  isLoading: boolean = false;
  errorMessage: string = '';

  // Form state
  form: FormGroup;
  isEditMode = false;

  // Search and filter state
  searchQueryTransfer = '';

  // Pagination
  currentPageTransfer = 1;
  itemsPerPageTransfer = 10;
  totalPagesTransfer = 1;

  // UI State
  isLoadingTransfer = false;
  errorMessageTransfer = '';

  // Dropdown options
  departments = [
    'Human Resources',
    'Finance',
    'Information Technology',
    'Marketing',
    'Operations',
    'Sales',
    'Customer Support',
    'Research & Development',
    'Administration'
  ];

  // Category options
  categoryOptions = [
    'Promotional',
    'Lateral',
    'Administrative',
    'Request',
    'Temporary'
  ];

  // Template Refs
  @ViewChild('transferModal') private transferModalRef!: TemplateRef<any>;
  @ViewChild('viewTransferModal') private viewTransferModalRef!: TemplateRef<any>;
  private modalRef: any;

  // AG Grid properties
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  rowData: TransferType[] = [];
  columnDefs: ColDef[] = [];
  defaultColDef: ColDef = {
    resizable: true,
    sortable: true,
    filter: true,
  };
  gridOptions = {
    pagination: true,
    paginationPageSize: 10,
    domLayout: 'autoHeight',
    suppressRowClickSelection: true,
    rowSelection: 'single',
    animateRows: true,
    onCellClicked: (event: any) => this.onCellClicked(event),
  };

  constructor(
    private fb: FormBuilder,
    private modalService: NgbModal,
    private http: HttpClient,
    private employeeTransferService: EmployeeTransferService
  ) {
    this.form = this.fb.group({
      transferTypeId: [''],
      orgId: ['', [Validators.required]],
      transferName: ['', [Validators.required, Validators.maxLength(100)]],
      transferCode: ['', [Validators.maxLength(20)]],
      category: ['', [Validators.required, Validators.maxLength(50)]],
      requiresConsent: [false],
      hasProbation: [false],
      probationDays: [0, [Validators.min(0), Validators.max(365)]],
      createdDate: [new Date().toISOString()]
    });
  }

  loadOrganizations(): void {
    this.isLoading = true;
    this.http.get(`${environment.apiUrl}/api/v1/organizations`).subscribe({
      next: (data: any) => {
        this.organizations = data || [];
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = 'Failed to load organizations. Please try again later.';
        this.isLoading = false;
      }
    });
  }

  ngOnInit(): void {
    this.loadTransferTypes();
    this.loadOrganizations();
    this.setupColumnDefs();
  }

  private setupColumnDefs(): void {
    this.columnDefs = [
      {
        headerName: 'Transfer Name',
        field: 'transferName',
        sortable: true,
        filter: true,
        flex: 1,
        minWidth: 180,
      },
      {
        headerName: 'Code',
        field: 'transferCode',
        sortable: true,
        filter: true,
        width: 120,
        cellRenderer: (params: any) => {
          return `<span class="badge bg-primary">${params.value || 'N/A'}</span>`;
        },
      },
      {
        headerName: 'Category',
        field: 'category',
        sortable: true,
        filter: true,
        width: 150,
        cellRenderer: (params: any) => {
          return `<span class="badge bg-secondary">${params.value || 'N/A'}</span>`;
        },
      },
      {
        headerName: 'Created Date',
        field: 'createdDate',
        sortable: true,
        filter: true,
        width: 150,
        cellRenderer: (params: any) => {
          return this.formatDateForTableCell(params.value);
        },
      },
      {
        headerName: 'Requires Consent',
        field: 'requiresConsent',
        sortable: true,
        filter: true,
        width: 150,
        cellRenderer: (params: any) => {
          const isRequired = params.value;
          const badgeClass = isRequired ? 'bg-success' : 'bg-secondary';
          const text = isRequired ? 'Yes' : 'No';
          return `<span class="badge ${badgeClass}">${text}</span>`;
        },
      },
      {
        headerName: 'Has Probation',
        field: 'hasProbation',
        sortable: true,
        filter: true,
        width: 130,
        cellRenderer: (params: any) => {
          const hasProbation = params.value;
          const badgeClass = hasProbation ? 'bg-info' : 'bg-secondary';
          const text = hasProbation ? 'Yes' : 'No';
          return `<span class="badge ${badgeClass}">${text}</span>`;
        },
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
              <button class="btn btn-sm btn-outline-primary me-1" data-action="edit" data-id="${params.data.transferTypeId}" title="Edit">
                <i class="bi bi-pencil"></i>
              </button>
              <button class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${params.data.transferTypeId}" title="Delete">
                <i class="bi bi-trash"></i>
              </button>
            </div>
          `;
        },
      },
    ];
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.updateRowData();
  }

  onCellClicked(event: any): void {
    const target = event.event.target as HTMLElement;
    const actionButton = target.closest('.action-buttons button');

    if (actionButton) {
      const action = actionButton.getAttribute('data-action');
      const id = actionButton.getAttribute('data-id');

      if (id) {
        const transferType = this.transferTypes.find(t => t.transferTypeId === id);
        if (transferType) {
          if (action === 'edit') {
            this.editTransferType(transferType);
          } else if (action === 'delete') {
            this.deleteTransferType(transferType.transferTypeId);
          }
        }
      }
    }
  }

  private formatDateForTableCell(dateString: string): string {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  openTransferModal(): void {
    this.isEditMode = false;
    this.form.reset({
      transferTypeId: '',
      orgId: '',
      transferName: '',
      transferCode: '',
      category: '',
      requiresConsent: false,
      hasProbation: false,
      probationDays: 0,
      createdDate: new Date().toISOString()
    });
    
    // Clear validators for transfer code in add mode
    this.form.get('transferCode')?.clearValidators();
    this.form.get('transferCode')?.updateValueAndValidity();
    
    this.modalService.open(this.transferModalRef, { size: 'lg', centered: true });
  }
  
  onProbationToggle(): void {
    const hasProbation = this.form.get('hasProbation')?.value;
    const probationDaysControl = this.form.get('probationDays');
    
    if (hasProbation) {
      probationDaysControl?.setValidators([Validators.required, Validators.min(1), Validators.max(365)]);
    } else {
      probationDaysControl?.clearValidators();
      probationDaysControl?.setValue(0);
    }
    probationDaysControl?.updateValueAndValidity();
  }

  editTransferType(transferType: TransferType): void {
    this.isEditMode = true;
    // Set form values for editing
    this.form.patchValue({
      transferTypeId: transferType.transferTypeId,
      orgId: transferType.orgId,
      transferName: transferType.transferName,
      transferCode: transferType.transferCode,
      category: transferType.category,
      requiresConsent: transferType.requiresConsent,
      hasProbation: transferType.hasProbation,
      probationDays: transferType.probationDays || 0,
      createdDate: transferType.createdDate || new Date().toISOString()
    });
    
    // Add required validator for transfer code in edit mode
    this.form.get('transferCode')?.setValidators([Validators.required, Validators.maxLength(20)]);
    this.form.get('transferCode')?.updateValueAndValidity();
    
    // Update validators based on probation status
    if (transferType.hasProbation) {
      this.form.get('probationDays')?.setValidators([Validators.required, Validators.min(1), Validators.max(365)]);
    } else {
      this.form.get('probationDays')?.clearValidators();
    }
    this.form.get('probationDays')?.updateValueAndValidity();
    
    // Open the modal
    this.modalService.open(this.transferModalRef, { size: 'lg', centered: true });
  }

  deleteTransferType(transferTypeId: string): void {
    // Show confirmation dialog
    Swal.fire({
      title: 'Are you sure?',
      text: 'This action cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33',
      confirmButtonText: 'Yes, delete it!'
    }).then((result) => {
      if (result.isConfirmed) {
        // Call delete API here
        this.employeeTransferService.deleteTransferType(transferTypeId).subscribe({
          next: () => {
            Swal.fire(
              'Deleted!',
              'The transfer type has been deleted.',
              'success'
            );
            // Reload the transfer types
            this.loadTransferTypes();
          },
          error: (error) => {
            console.error('Error deleting transfer type:', error);
            Swal.fire(
              'Error!',
              'There was an error deleting the transfer type.',
              'error'
            );
          }
        });
      }
    });
  }

  loadTransfers(): void {
    // Mock data for demonstration
    this.transfers = [
      {
        id: '1',
        employeeName: 'John Doe',
        employeeId: 'EMP-001',
        currentDepartment: 'Information Technology',
        newDepartment: 'Research & Development',
        transferDate: '2025-09-01',
        transferType: 'Lateral',
        status: 'Approved',
        effectiveDate: '2025-09-15',
        reason: 'Better alignment with skills and project requirements',
        approvedBy: 'Jane Smith (HR Manager)',
        approvedDate: '2025-08-25'
      },
      {
        id: '2',
        employeeName: 'Alice Johnson',
        employeeId: 'EMP-042',
        currentDepartment: 'Marketing',
        newDepartment: 'Sales',
        transferDate: '2025-10-01',
        transferType: 'Permanent',
        status: 'Pending',
        reason: 'Career growth opportunity',
        notes: 'Requires additional training'
      }
    ];
    this.filteredTransfers = [...this.transfers];
    // Removed this.updatePaginationTransfer();
  }

  loadTransferTypes(): void {
    this.isLoading = true;
    this.errorMessage = '';
    
    this.employeeTransferService.getTransferTypes().subscribe({
      next: (response: any) => {
        // Handle different response formats
        let transferTypes: TransferType[] = [];
        
        if (Array.isArray(response)) {
          // If response is already an array, use it directly
          transferTypes = response;
        } else if (response && Array.isArray(response.data)) {
          // If response has a data property that's an array, use that
          transferTypes = response.data;
        } else if (response && response.data && typeof response.data === 'object') {
          // If data is an object, convert it to an array
          transferTypes = Object.values(response.data);
        }
        
        this.transferTypes = transferTypes;
        this.filteredTransferTypes = [...this.transferTypes];
        this.updateRowData(); // Update row data for ag-grid
        this.isLoading = false;
      },
      error: (error) => {
        this.errorMessage = 'Failed to load transfer types. Please try again later.';
        this.isLoading = false;
        
        // For debugging - log the error details
        if (error.error) {
        }
      }
    });
  }

  updateRowData(): void {
    this.rowData = this.filteredTransferTypes; // Use filteredTransferTypes as the source for rowData
    if (this.gridApi) {
      this.gridApi.setGridOption('rowData', this.rowData);
    }
  }

  saveTransferType(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    
    this.isLoading = true;
    const formData = this.form.getRawValue();
    
    // Generate transfer code if it's a new record and code is empty
    if (!this.isEditMode && !formData.transferCode) {
      formData.transferCode = this.generateTransferCode(formData.transferName);
    }
    
    // Prepare the transfer type data according to the API expected format
    const transferTypeData: any = {
      transferTypeId: formData.transferTypeId || this.generateUUID(),
      orgId: formData.orgId || this.organizations[0]?.orgId || '3fa85f64-5717-4562-b3fc-2c963f66afa6',
      transferName: formData.transferName,
      transferCode: formData.transferCode,
      category: formData.category,
      requiresConsent: Boolean(formData.requiresConsent),
      hasProbation: Boolean(formData.hasProbation),
      probationDays: formData.hasProbation ? Number(formData.probationDays) : 0,
      createdDate: this.isEditMode 
        ? (formData.createdDate || new Date().toISOString())
        : new Date().toISOString()
    };
    
    // Remove any undefined or null values that might cause issues
    Object.keys(transferTypeData).forEach(key => {
      if (transferTypeData[key] === undefined || transferTypeData[key] === null) {
        delete transferTypeData[key];
      }
    });
    
    const request$ = this.isEditMode
      ? this.employeeTransferService.updateTransferType(transferTypeData as TransferType)
      : this.employeeTransferService.createTransferType(transferTypeData as Omit<TransferType, 'transferTypeId' | 'createdDate'>);
    
    request$.subscribe({
      next: (response: TransferType) => {
        this.isLoading = false;
        Swal.fire({
          icon: 'success',
          title: 'Success!',
          text: `Transfer type ${this.isEditMode ? 'updated' : 'created'} successfully.`,
          timer: 2000,
          showConfirmButton: false
        });
        this.loadTransferTypes();
        this.modalService.dismissAll();
        this.form.reset({
          status: 'Pending',
          requiresConsent: false,
          hasProbation: false,
          probationDays: 0
        });
        this.isEditMode = false;
      },
      error: (error) => {
        this.isLoading = false;
        
        let errorMessage = `Failed to ${this.isEditMode ? 'update' : 'create'} transfer type. `;
        
        if (error.error && error.error.message) {
          errorMessage += error.error.message;
        } else if (error.status === 0) {
          errorMessage += 'Unable to connect to the server. Please check your connection.';
        } else if (error.status === 500) {
          errorMessage += 'Server error occurred. Please try again later.';
        } else {
          errorMessage += 'An unexpected error occurred.';
        }
        
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: errorMessage,
          confirmButtonText: 'OK'
        });
      }
    });
  }
  
  generateTransferCode(name: string): string {
    if (!name) return '';
    
    // Check for special cases first
    const specialCases: {[key: string]: string} = {
      'Promotional': 'PROM-MGR',
      'Department Shift': 'LAT-DEP',
      'Admin Office Relocation': 'ADM-LOC',
      'Employee Request Transfer': 'REQ-TRF',
      'Temporary Assignment': 'TMP-ASSGN',
      'Volunteer Assignments': 'VOL001',
      'New Reason': 'NW002',
      'NewReason': 'NWE002'
    };

    // Check if the name matches any special case
    if (specialCases[name]) {
      return specialCases[name];
    }

    // Default code generation logic
    const words = name.split(' ');
    if (words.length === 1) {
      // For single word, take first 3-4 characters and make uppercase
      return name.substring(0, 4).toUpperCase();
    } else {
      // For multiple words, take first 3 characters of first word and first 3 of last word
      const first = words[0].substring(0, 3).toUpperCase();
      const last = words[words.length - 1].substring(0, 3).toUpperCase();
      return `${first}-${last}`;
    }
  }

  private generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  departmentValidator(group: AbstractControl): { [key: string]: boolean } | null {
    const currentDept = group.get('currentDepartment')?.value;
    const newDept = group.get('newDepartment')?.value;

    if (currentDept && newDept && currentDept === newDept) {
      return { 'sameDepartment': true };
    }
    return null;
  }

  applySearch(): void {
    if (!this.searchQueryTransfer.trim()) {
      this.filteredTransfers = [...this.transfers];
      // Removed this.updatePaginationTransfer();
      return;
    }

    const query = this.searchQueryTransfer.toLowerCase().trim();
    this.filteredTransfers = this.transfers.filter(transfer =>
      transfer.employeeName.toLowerCase().includes(query) ||
      transfer.employeeId.toLowerCase().includes(query) ||
      transfer.currentDepartment.toLowerCase().includes(query) ||
      transfer.newDepartment.toLowerCase().includes(query) ||
      transfer.transferType.toLowerCase().includes(query)
    );

    this.currentPageTransfer = 1;
    // Removed this.updatePaginationTransfer();
  }

  applySearchTransferType(): void {
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchQuery);
    }
  }

  // Removed updatePaginationTransfer and updatePagination
  // Removed paginatedTransfers and paginatedTransferTypes getters
  // Removed onPageChange and onPageChangeTransferType methods

  openAddModal(): void {
    this.isEditMode = false;
    this.currentTransfer = null;
    this.form.reset({
      transferTypeId: '',
      orgId: '',
      transferName: '',
      transferCode: '',
      category: '',
      requiresConsent: false,
      hasProbation: false,
      probationDays: 0
    });
    this.modalRef = this.modalService.open(this.transferModalRef, { size: 'lg' });
  }

  openEditModal(transfer: Transfer): void {
    this.isEditMode = true;
    this.currentTransfer = { ...transfer };
    
    // Only patch values that exist in the form
    const formValue: any = { ...transfer };
    
    // Remove any properties that don't exist in the form
    Object.keys(formValue).forEach(key => {
      if (!this.form.contains(key)) {
        delete formValue[key];
      }
    });
    
    this.form.patchValue(formValue);
    this.modalRef = this.modalService.open(this.transferModalRef, { size: 'lg' });
  }

  openViewModal(transfer: Transfer): void {
    this.currentTransfer = transfer;
    this.modalRef = this.modalService.open(this.viewTransferModalRef, { size: 'lg' });
  }

  saveTransfer(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const formData = this.form.value;
    const transfer: Transfer = {
      ...formData,
      id: this.isEditMode && this.currentTransfer?.id 
        ? this.currentTransfer.id 
        : Math.random().toString(36).substr(2, 9),
      approvedBy: formData.status === 'Approved' 
        ? 'System Admin' 
        : (this.currentTransfer?.approvedBy || ''),
      approvedDate: formData.status === 'Approved' 
        ? new Date().toISOString().split('T')[0]
        : (this.currentTransfer?.approvedDate || '')
    };

    if (this.isEditMode) {
      const index = this.transfers.findIndex(t => t.id === transfer.id);
      if (index !== -1) {
        this.transfers[index] = transfer;
      }
      this.showSuccess('Transfer updated successfully');
    } else {
      this.transfers.unshift(transfer);
      this.showSuccess('Transfer added successfully');
    }

    this.filteredTransfers = [...this.transfers];
    // Removed this.updatePagination();
    this.modalRef.close();
  }

  confirmDelete(id: string): void {
    Swal.fire({
      title: 'Are you sure?',
      text: 'You will not be able to recover this transfer record!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'No, keep it',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((result) => {
      if (result.isConfirmed) {
        this.deleteTransfer(id);
      }
    });
  }

  deleteTransfer(id: string): void {
    const index = this.transfers.findIndex(t => t.id === id);
    if (index !== -1) {
      this.transfers.splice(index, 1);
      this.filteredTransfers = this.filteredTransfers.filter(t => t.id !== id);
      // Removed this.updatePagination();
      this.showSuccess('Transfer deleted successfully');
    }
  }

  exportTransfers(): void {
    // In a real app, this would export the data to a file
    console.log('Exporting transfers:', this.filteredTransfers);
    this.showSuccess('Export functionality will be implemented here');
  }

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'Approved':
        return 'bg-success';
      case 'Pending':
        return 'bg-warning text-dark';
      case 'Rejected':
        return 'bg-danger';
      case 'Completed':
        return 'bg-info';
      default:
        return 'bg-secondary';
    }
  }

  private formatDateForInput(dateString: string): string {
    if (!dateString) return '';
    return new Date(dateString).toISOString().split('T')[0];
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
}