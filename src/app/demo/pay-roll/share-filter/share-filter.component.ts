// shared-filter.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FilterService, FilterState } from 'src/app/services/payrollfilterservice';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-shared-filter',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './shared-filter.component.html',
  styleUrls: ['./shared-filter.component.scss']
})
export class ShareFilterComponent implements OnInit, OnDestroy {
  // Filter properties
  branches: any[] = [];
  allDepartments: any[] = [];
  filteredDepartments: any[] = [];
  selectedBranchId: string = '';
  selectedDepartmentId: string = '';
  searchTerm: string = '';
  selectedYear: string = '';
  selectedMonth: string = '';
  years: string[] = [];
  months: { value: string; name: string }[] = [];
  
  private filterSubscription: Subscription;

  constructor(private filterService: FilterService) {}

  ngOnInit(): void {
    // Initialize from filter service
    this.filterSubscription = this.filterService.currentFilters.subscribe(filters => {
      this.selectedBranchId = filters.branchId || '';
      this.selectedDepartmentId = filters.departmentId || '';
      this.searchTerm = filters.searchTerm || '';
      this.selectedYear = filters.year || '';
      this.selectedMonth = filters.month || '';
      
      // Update UI elements if needed
      this.updateDepartmentFilter();
    });
    
    // Initialize filter options (you might need to fetch these from API)
    this.initializeFilterOptions();
  }

  ngOnDestroy(): void {
    if (this.filterSubscription) {
      this.filterSubscription.unsubscribe();
    }
  }

  initializeFilterOptions(): void {
    // Initialize years and months (similar to your main component)
    const currentYear = new Date().getFullYear();
    this.years = Array.from({length: 5}, (_, i) => (currentYear - i).toString()).reverse();
    
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    
    this.months = Array.from({length: 12}, (_, i) => ({
      value: (i + 1).toString().padStart(2, '0'),
      name: monthNames[i]
    }));
    
    // You might need to fetch branches and departments from API here
  }

  onBranchChange(branchId: string): void {
    this.selectedBranchId = branchId;
    this.selectedDepartmentId = '';
    this.updateDepartmentFilter();
    this.updateFilterService();
  }

  onDepartmentChange(departmentId: string): void {
    this.selectedDepartmentId = departmentId;
    this.updateFilterService();
  }

  onYearChange(year: string): void {
    this.selectedYear = year;
    this.updateFilterService();
  }

  onMonthChange(month: string): void {
    this.selectedMonth = month;
    this.updateFilterService();
  }

  onSearch(searchTerm: string): void {
    this.searchTerm = searchTerm;
    this.updateFilterService();
  }

  resetFilters(): void {
    this.selectedBranchId = '';
    this.selectedDepartmentId = '';
    this.searchTerm = '';
    this.updateDepartmentFilter();
    this.updateFilterService();
  }

  private updateDepartmentFilter(): void {
    if (!this.selectedBranchId) {
      this.filteredDepartments = this.allDepartments;
    } else {
      this.filteredDepartments = this.allDepartments.filter(
        dept => dept.branch_id === this.selectedBranchId || 
                 dept.branchId === this.selectedBranchId
      );
    }
  }

  private updateFilterService(): void {
    this.filterService.updateFilters({
      branchId: this.selectedBranchId,
      departmentId: this.selectedDepartmentId,
      year: this.selectedYear,
      month: this.selectedMonth,
      searchTerm: this.searchTerm,
      payrolls: [], // This will be populated by the main component
      filteredPayrolls: [] // This will be populated by the main component
    });
  }
}