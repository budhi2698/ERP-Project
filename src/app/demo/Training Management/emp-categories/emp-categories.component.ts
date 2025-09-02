import { Component, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import Swal from 'sweetalert2';
import { finalize, tap, catchError } from 'rxjs/operators';
import { AuthService } from '../../../core/services/auth.service';
import { Observable, of, forkJoin } from 'rxjs'; // Import Observable, of, and forkJoin
import { AgGridAngular, AgGridModule } from 'ag-grid-angular';
import type { ColDef, GridReadyEvent, GridApi } from 'ag-grid-community';

interface TrainingCategory {
  categoryId: string; // Changed from 'id'
  categoryName: string;
  categoryCode: string;
  description?: string;
  isActive: boolean;
  orgId?: string; // Corrected from organizationId
  organizationName?: string;
  createdDate: string;
  modifiedDate: string;
}

interface Organization {
  orgId: string;
  orgName: string;
  orgCode: string;
  countryName: string;
  dzongkhag: string;
  thromde: string;
  parentOrgId: string | null;
  parentOrgName: string | null;
  orgLevel: string | null;
  childOrganizationsCount: number;
  createdDate: string;
}

@Component({
  selector: 'app-emp-categories',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    NgbModule,
    AgGridModule
  ],
  templateUrl: './emp-categories.component.html',
  styleUrls: ['./emp-categories.component.scss']
})
export class EmpCategoriesComponent implements OnInit {
  categories: TrainingCategory[] = [];
  filteredCategories: TrainingCategory[] = [];
  organizations: Organization[] = [];
  currentCategory: TrainingCategory | null = null;
  private apiUrl = environment.apiUrl;
  isLoading = false;

  searchQuery = '';
  
  // AG Grid Properties
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;
  private gridApi!: GridApi;
  
  rowData: TrainingCategory[] = [];
  
  columnDefs: ColDef[] = [
    {
      headerName: 'Category Name',
      field: 'categoryName',
      sortable: true,
      filter: true,
      flex: 2,
      cellRenderer: (params: any) => {
        const description = params.data.description ? `<div class="text-muted small">${params.data.description}</div>` : '';
        return `${params.value}${description}`;
      }
    },
    {
      headerName: 'Code',
      field: 'categoryCode',
      sortable: true,
      filter: true,
      flex: 1
    },
    {
      headerName: 'Organization',
      field: 'organizationName',
      sortable: true,
      filter: true,
      flex: 1
    },
    {
      headerName: 'Status',
      field: 'isActive',
      sortable: true,
      filter: true,
      valueFormatter: (params) => (params.value ? 'Active' : 'Inactive'),
      cellRenderer: (params: any) => {
        const status = params.value;
        const badgeClass = status ? 'bg-success' : 'bg-secondary';
        const text = status ? 'Active' : 'Inactive';
        return `<span class="badge ${badgeClass}">${text}</span>`;
      }
    },
    {
      headerName: 'Created Date',
      field: 'createdDate',
      sortable: true,
      filter: true,
      valueFormatter: (params) => this.formatDate(params.value),
      flex: 1.5
    },
    {
      headerName: 'Modified Date',
      field: 'modifiedDate',
      sortable: true,
      filter: true,
      valueFormatter: (params) => this.formatDate(params.value),
      flex: 1.5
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
            <button class="view-btn" data-action="view" data-id="${params.data.categoryId}" title="View">
              <i class="bi bi-eye"></i>
            </button>
            <button class="edit-btn" data-action="edit" data-id="${params.data.categoryId}" title="Edit">
              <i class="bi bi-pencil"></i>
            </button>
            <button class="delete-btn" data-action="delete" data-id="${params.data.categoryId}" title="Delete">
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
  successMessage = '';
  errorMessage = '';
  
  // canEdit: boolean = false;
  canViewDetails: boolean = true;

  form: FormGroup;
  isAddMode: boolean = false;

  @ViewChild('trainingModal') trainingModal!: TemplateRef<any>;
  @ViewChild('viewModal') viewModal!: TemplateRef<any>;
  private modalRef: any;

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private modalService: NgbModal,
    private authService: AuthService
  ) {
    // this.canEdit = this.authService.hasFullAccess() || 
    //               this.authService.hasPermissionForModule('training_categories', 'write');
    
    this.form = this.fb.group({
      categoryName: ['', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(100)
      ]],
      categoryCode: ['', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(50),
        Validators.pattern('^[a-zA-Z0-9_-]+$')
      ]],
      description: ['', Validators.maxLength(500)],
      organizationId: ['', Validators.required],
      status: [true]
    });
  }
  
  canEdit(): boolean {
    return this.authService.hasFullAccess() || 
           this.authService.hasPermissionForModule('training_categories', 'write');
  }

  ngOnInit(): void {
    this.loadOrganizations().subscribe(orgs => {
      this.loadCategoriesWithOrganizations(orgs); // Pass loaded organizations
    });
    
    // Listen to category name changes to generate code
    this.form.get('categoryName')?.valueChanges.subscribe(name => {
      if (this.isAddMode && name) {
        const code = this.generateCategoryCode(name);
        this.form.patchValue({ categoryCode: code }, { emitEvent: false });
      }
    });
  }

  private generateCategoryCode(name: string): string {
    // Take first 2 characters of each word and convert to uppercase
    const code = name
      .split(' ')
      .filter(word => word.length > 0)
      .map(word => word.substring(0, 2).toUpperCase())
      .join('');
    
    // Add 3-digit number (001, 002, etc.)
    const existingCodes = this.categories.map(c => c.categoryCode);
    let counter = 1;
    let newCode = '';
    
    do {
      newCode = `${code}${counter.toString().padStart(3, '0')}`;
      counter++;
    } while (existingCodes.includes(newCode) && counter < 1000);
    
    return newCode;
  }

  private processCategories(categories: TrainingCategory[], organizations: Organization[]): void {
    this.categories = categories.map(category => {
      const org = organizations.find(o => o.orgId === category.orgId);
      return {
        ...category,
        organizationName: org ? org.orgName : 'N/A'
      };
    });
    this.rowData = [...this.categories]; // Set rowData for AG Grid
    // This is not needed anymore as AG Grid handles filtering internally
    // this.applyFilter(); 
  }

  loadOrganizations(): Observable<Organization[]> {
    return this.http.get<Organization[]>(`${this.apiUrl}/api/v1/organizations`)
      .pipe(
        tap(organizations => {
          this.organizations = organizations || [];
        }),
        catchError(error => {
          console.error('Error loading organizations:', error);
          Swal.fire('Error', 'Failed to load organizations', 'error');
          return of([]); // Return an empty observable to continue the stream
        })
      );
  }

  loadCategories(): void { // This method will now be a wrapper or removed
    // This method is no longer directly fetching and processing categories
    // The logic has been moved to loadCategoriesWithOrganizations to ensure organization data is present.
    // This can be removed if not needed elsewhere, or remain as a placeholder.
    console.warn("loadCategories() called without organizations. Ensure it's called via loadOrganizations().subscribe(...).");
  }

  private loadCategoriesWithOrganizations(organizations: Organization[]): void {
    this.isLoading = true;
    this.http.get<TrainingCategory[]>(`${this.apiUrl}/api/v1/training/categories`)
      .pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: (categories) => {
          const organizationsMap = new Map<string, Organization>();
          organizations.forEach(org => organizationsMap.set(org.orgId, org));

          const categoriesToProcess: TrainingCategory[] = [];
          const missingOrgIds: string[] = [];

          categories.forEach(category => {
            if (category.orgId && !organizationsMap.has(category.orgId)) {
              missingOrgIds.push(category.orgId);
            }
            categoriesToProcess.push(category);
          });

          if (missingOrgIds.length > 0) {
            // Fetch missing organizations individually
            const missingOrgObservables = missingOrgIds.map(orgId =>
              this.http.get<Organization>(`${this.apiUrl}/api/v1/organizations/${orgId}`).pipe(
                catchError(() => of(null)) // Return null if fetching fails for a single organization
              )
            );

            forkJoin(missingOrgObservables).subscribe(fetchedOrgs => {
              fetchedOrgs.forEach(org => {
                if (org) {
                  organizationsMap.set(org.orgId, org);
                }
              });
              this.processCategories(categoriesToProcess, Array.from(organizationsMap.values()));
            });
          } else {
            this.processCategories(categoriesToProcess, organizations);
          }
        },
        error: (error) => {
          console.error('Error loading categories:', error);
          Swal.fire('Error', 'Failed to load training categories', 'error');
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
      const categoryId = actionButton.getAttribute('data-id');

      const category = this.categories.find(c => c.categoryId === categoryId);
  
      if (category) {
        if (action === 'view') {
          this.openViewModal(category);
        } else if (action === 'edit') {
          this.openEditModal(category);
        } else if (action === 'delete') {
          this.confirmDelete(category.categoryId);
        }
      } else {
        console.warn("Category not found for ID:", categoryId);
      }
    } else {
      console.log("Clicked element is not an action button.", target);
    }
  }
  
  applySearch(): void {
    if (this.gridApi) {
      this.gridApi.setGridOption('quickFilterText', this.searchQuery);
    }
  }

  applyFilter(): void {
    // AG Grid handles filtering internally with quickFilterText
    this.applySearch();
  }

  openAddModal(): void {
    if (!this.canEdit()) return; // Use the method here
    
    this.isEditMode = false;
    this.isAddMode = true;
    this.currentCategory = null;
    this.form.reset();
    this.form.get('categoryCode')?.disable();
    this.modalRef = this.modalService.open(this.trainingModal, { size: 'lg', centered: true, backdrop: 'static' });
  }

  openEditModal(category: TrainingCategory): void {
    if (!this.canEdit()) return; // Use the method here
    
    this.isEditMode = true;
    this.isAddMode = false;
    this.currentCategory = category;
    this.form.patchValue({
      categoryName: category.categoryName,
      categoryCode: category.categoryCode,
      description: category.description,
      isActive: category.isActive
    });
    this.form.get('categoryCode')?.enable();
    this.modalRef = this.modalService.open(this.trainingModal, { size: 'lg', centered: true, backdrop: 'static' });
  }

  openViewModal(category: TrainingCategory): void {
    this.currentCategory = { ...category };
    this.modalRef = this.modalService.open(this.viewModal, { size: 'lg' });
  }

  saveCategory(): void {
    if (!this.canEdit()) return; // Use the method here
    
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const categoryData = {
      orgId: this.form.get('organizationId')?.value,
      categoryName: this.form.get('categoryName')?.value,
      categoryCode: this.form.get('categoryCode')?.value,
      isActive: this.form.get('status')?.value === true || this.form.get('status')?.value === 'true'
    };
    
    this.isLoading = true;

    const request = this.isEditMode && this.currentCategory?.categoryId
      ? this.http.put(`${this.apiUrl}/api/v1/training/categories/${this.currentCategory.categoryId}`, categoryData)
      : this.http.post(`${this.apiUrl}/api/v1/training/categories`, categoryData);

    request.pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: () => {
          Swal.fire('Success', `Category ${this.isEditMode ? 'updated' : 'created'} successfully`, 'success');
          // this.loadCategories(); // No longer needed as AG Grid updates automatically with new rowData
          this.modalRef.close();
        },
        error: (error) => {
          console.error(`Error ${this.isEditMode ? 'updating' : 'creating'} category:`, error);
          Swal.fire('Error', `Failed to ${this.isEditMode ? 'update' : 'create'} category`, 'error');
        }
      });
  }

  confirmDelete(id: string): void {
    if (!this.canEdit()) return; // Use the method here
    
    Swal.fire({
      title: 'Are you sure?',
      text: 'You will not be able to recover this category!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'No, keep it'
    }).then((result) => {
      if (result.isConfirmed) {
        this.isLoading = true;
        this.http.delete(`${this.apiUrl}/api/v1/training/categories/${id}`)
          .pipe(finalize(() => this.isLoading = false))
          .subscribe({
            next: () => {
              Swal.fire('Deleted!', 'The category has been deleted.', 'success');
              // this.loadCategories(); // No longer needed as AG Grid updates automatically with new rowData
              this.loadCategoriesWithOrganizations(this.organizations);
            },
            error: (error) => {
              console.error('Error deleting category:', error);
              Swal.fire('Error', 'Failed to delete category', 'error');
            }
          });
      }
    });
  }

  formatDate(dateString: string): string {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getStatusBadgeClass(isActive: boolean): string {
    return isActive ? 'bg-success' : 'bg-secondary';
  }

  getStatusText(isActive: boolean): string {
    return isActive ? 'Active' : 'Inactive';
  }
  
  // Removed pagination methods as AG Grid handles it
  // updateTotalPages(): void {
  //   this.totalPages = Math.ceil(this.filteredCategories.length / this.itemsPerPage) || 1;
  // }
  
  // get paginatedCategories(): TrainingCategory[] {
  //   const start = (this.currentPage - 1) * this.itemsPerPage;
  //   return this.filteredCategories.slice(start, start + this.itemsPerPage);
  // }
  
  // onPageChange(page: number): void {
  //   if (page >= 1 && page <= this.totalPages) {
  //     this.currentPage = page;
  //     window.scrollTo({ top: 0, behavior: 'smooth' });
  //   }
  // }
}