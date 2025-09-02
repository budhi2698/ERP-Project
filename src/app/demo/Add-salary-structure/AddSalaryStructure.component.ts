import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, ValidationErrors, FormArray, FormControl } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { CommonModule } from '@angular/common';

interface SalaryStructure {
    id?: string;
    gradeId: string;
    componentId: string;
    componentValue: number;
    isVariable: boolean;
    performanceLinked: boolean;
    revisionCycle: string;
    effectiveFrom: string;
    effectiveTo: string;
}

interface Grade {
    gradeId: string;
    gradeName: string;
}

interface SalaryComponent {
    componentId: string;
    componentName: string;
    isMandatory: boolean;
}

@Component({
    standalone: true,
    selector: 'app-salary-structure',
    templateUrl: './AddSalaryStructure.component.html',
    styleUrls: ['./AddSalaryStructure.component.scss'],
    imports: [CommonModule, FormsModule, ReactiveFormsModule]
})
export class SalaryStructureComponent implements OnInit {
    salaryStructures: SalaryStructure[] = [];
    filteredSalaryStructures: SalaryStructure[] = [];
    paginatedSalaryStructures: SalaryStructure[] = [];
    grades: Grade[] = [];
    components: SalaryComponent[] = [];
    currentSalaryStructure: SalaryStructure | null = null;
    searchQuery: string = '';
    currentPage: number = 1;
    itemsPerPage: number = 10;
    totalPages: number = 1;
    pages: number[] = [];
    isLoading: boolean = false;
    errorMessage: string = '';
    isEditMode: boolean = false;
    
    // Multi-step form properties
    currentStep: number = 1;

    form: FormGroup;

    constructor(
        private fb: FormBuilder,
        private modalService: NgbModal,
        private http: HttpClient
    ) {
        this.form = this.fb.group({
            gradeId: ['', Validators.required],
            revisionCycle: ['Yearly'],
            effectiveFrom: ['', Validators.required],
            effectiveTo: [null]
        }, { validators: this.dateValidator });
    }

    dateValidator(group: FormGroup): ValidationErrors | null {
        const from = group.get('effectiveFrom')?.value;
        const to = group.get('effectiveTo')?.value;

        if (from && to && new Date(to) < new Date(from)) {
            return { dateRange: true };
        }
        return null;
    }

    async ngOnInit(): Promise<void> {
        await this.loadGrades();
        await this.loadComponents();
        this.loadSalaryStructures();
    }

    loadSalaryStructures(): void {
        this.isLoading = true;
        this.http.get<any>(`${environment.payrollApiUrl}/api/payRoll/getAllSalaryStructure`).subscribe({
            next: (response) => {
                console.log('API Response:', response);

                if (response?.salaryStructures) {
                    this.salaryStructures = response.salaryStructures;
                } else if (Array.isArray(response)) {
                    this.salaryStructures = response;
                } else {
                    this.salaryStructures = [];
                }

                this.filteredSalaryStructures = [...this.salaryStructures];
                this.paginateData();
                this.isLoading = false;
            },
            error: (err) => {
                this.errorMessage = 'Failed to load salary structures';
                this.isLoading = false;
                console.error('Error loading salary structures:', err);
            }
        });
    }

    async loadGrades(): Promise<void> {
        console.log('Fetching grades from:', `${environment.apiUrl}/api/v1/job-grades`);
        return new Promise((resolve) => {
            this.http.get<any[]>(`${environment.apiUrl}/api/v1/job-grades`).subscribe({
                next: (data) => {
                    console.log('Grades received:', data);
                    this.grades = data;
                    resolve();
                },
                error: (err) => {
                    console.error('Failed to load grades', err);
                    resolve();
                }
            });
        });
    }

    async loadComponents(): Promise<void> {
        console.log('Fetching components from:', `${environment.payrollApiUrl}/api/payRoll/getComponents`);
        return new Promise((resolve) => {
            this.http.get<any[]>(`${environment.payrollApiUrl}/api/payRoll/getComponents`).subscribe({
                next: (data) => {
                    console.log('Components received:', data);
                    this.components = data;
                    resolve();
                },
                error: (err) => {
                    console.error('Failed to load components', err);
                    resolve();
                }
            });
        });
    }

    getGradeName(gradeId: string): string {
        const grade = this.grades.find(g => g.gradeId === gradeId);
        return grade ? grade.gradeName : 'N/A';
    }

    getComponentName(componentId: string): string {
        const component = this.components.find(c => c.componentId === componentId);
        return component ? component.componentName : 'N/A';
    }

    applySearchSalaryStructure(): void {
        const query = this.searchQuery.toLowerCase();
        if (!query) {
            this.filteredSalaryStructures = [...this.salaryStructures];
        } else {
            this.filteredSalaryStructures = this.salaryStructures.filter(structure => {
                return (
                    this.getGradeName(structure.gradeId).toLowerCase().includes(query) ||
                    this.getComponentName(structure.componentId).toLowerCase().includes(query) ||
                    (structure.revisionCycle && structure.revisionCycle.toLowerCase().includes(query))
                );
            });
        }
        this.currentPage = 1;
        this.paginateData();
    }

    paginateData(): void {
        this.totalPages = Math.ceil(this.filteredSalaryStructures.length / this.itemsPerPage);
        this.pages = Array.from({ length: this.totalPages }, (_, i) => i + 1);

        const startIndex = (this.currentPage - 1) * this.itemsPerPage;
        const endIndex = startIndex + this.itemsPerPage;
        this.paginatedSalaryStructures = this.filteredSalaryStructures.slice(startIndex, endIndex);
    }

    onPageChangeSalaryStructure(page: number): void {
        if (page >= 1 && page <= this.totalPages) {
            this.currentPage = page;
            this.paginateData();
        }
    }

    openSalaryStructureModal(content: any, structure?: SalaryStructure): void {
        this.isEditMode = !!structure;
        this.currentStep = 1;
        
        // Reset form
        this.form.reset({
            revisionCycle: 'Yearly'
        });
        
        // Remove all dynamic controls
        this.components.forEach(comp => {
            this.removeComponentControls(comp.componentId);
        });

        if (this.isEditMode && structure) {
            this.currentSalaryStructure = structure;
            this.form.patchValue({
                gradeId: structure.gradeId,
                revisionCycle: structure.revisionCycle,
                effectiveFrom: structure.effectiveFrom,
                effectiveTo: structure.effectiveTo
            });
            
            // Add controls for the component being edited
            this.addComponentControls(structure.componentId);
            this.form.patchValue({
                [`componentValue_${structure.componentId}`]: structure.componentValue,
                [`isVariable_${structure.componentId}`]: structure.isVariable,
                [`performanceLinked_${structure.componentId}`]: structure.performanceLinked
            });
        } else {
            this.currentSalaryStructure = null;
            // Add controls for all components
            this.components.forEach(comp => {
                this.addComponentControls(comp.componentId);
                
                // Set default value for mandatory components
                if (comp.isMandatory) {
                    this.form.patchValue({
                        [`componentValue_${comp.componentId}`]: 0
                    });
                }
            });
        }
        
        this.modalService.open(content, { ariaLabelledBy: 'modal-basic-title', size: 'xl' });
    }

    addComponentControls(componentId: string): void {
        if (!this.form.contains(`componentValue_${componentId}`)) {
            this.form.addControl(`componentValue_${componentId}`, this.fb.control(0, 
                this.components.find(c => c.componentId === componentId)?.isMandatory ? Validators.required : null));
            this.form.addControl(`isVariable_${componentId}`, this.fb.control(false));
            this.form.addControl(`performanceLinked_${componentId}`, this.fb.control(false));
            this.form.addControl(`calcBase_${componentId}`, this.fb.control(''));
            this.form.addControl(`calcOperator_${componentId}`, this.fb.control('*'));
            this.form.addControl(`calcValue_${componentId}`, this.fb.control(0));
        }
    }

    removeComponentControls(componentId: string): void {
        if (this.form.contains(`componentValue_${componentId}`)) {
            this.form.removeControl(`componentValue_${componentId}`);
            this.form.removeControl(`isVariable_${componentId}`);
            this.form.removeControl(`performanceLinked_${componentId}`);
            this.form.removeControl(`calcBase_${componentId}`);
            this.form.removeControl(`calcOperator_${componentId}`);
            this.form.removeControl(`calcValue_${componentId}`);
        }
    }

    getComponentControl(controlName: string): FormControl {
        return this.form.get(controlName) as FormControl;
    }

    nextStep(): void {
        if (this.currentStep === 1 && this.form.get('gradeId')?.valid) {
            this.currentStep = 2;
        } else if (this.currentStep === 2 && this.areMandatoryComponentsFilled()) {
            this.currentStep = 3;
        }
    }

    previousStep(): void {
        if (this.currentStep > 1) {
            this.currentStep--;
        }
    }

    calculateComponentValue(component: SalaryComponent, index: number): void {
        // If this is not the first component and has calculation settings
        if (index > 0) {
            const baseComponentId = this.getComponentControl(`calcBase_${component.componentId}`).value;
            const operator = this.getComponentControl(`calcOperator_${component.componentId}`).value;
            const calcValue = this.getComponentControl(`calcValue_${component.componentId}`).value;
            
            if (baseComponentId && calcValue !== null) {
                const baseValue = this.getComponentControl(`componentValue_${baseComponentId}`).value;
                
                if (baseValue !== null) {
                    let calculatedValue = 0;
                    
                    switch (operator) {
                        case '+':
                            calculatedValue = baseValue + calcValue;
                            break;
                        case '-':
                            calculatedValue = baseValue - calcValue;
                            break;
                        case '*':
                            calculatedValue = baseValue * calcValue;
                            break;
                        case '/':
                            calculatedValue = calcValue !== 0 ? baseValue / calcValue : 0;
                            break;
                        case '%':
                            calculatedValue = baseValue * (calcValue / 100);
                            break;
                    }
                    
                    // Update the component value
                    this.getComponentControl(`componentValue_${component.componentId}`).setValue(
                        Math.round(calculatedValue * 100) / 100, 
                        { emitEvent: false }
                    );
                }
            }
        }
    }

    updateCalculation(component: SalaryComponent): void {
        const index = this.components.findIndex(c => c.componentId === component.componentId);
        if (index > 0) {
            this.calculateComponentValue(component, index);
        }
    }

    calculateTotal(): number {
        let total = 0;
        this.components.forEach(comp => {
            const value = this.getComponentControl(`componentValue_${comp.componentId}`)?.value;
            if (value) {
                total += Number(value);
            }
        });
        return Math.round(total * 100) / 100;
    }

    areMandatoryComponentsFilled(): boolean {
        return this.components
            .filter(comp => comp.isMandatory)
            .every(comp => {
                const value = this.getComponentControl(`componentValue_${comp.componentId}`)?.value;
                return value !== null && value !== undefined && value !== '';
            });
    }

    saveSalaryStructure(): void {
        if (this.form.invalid || !this.areMandatoryComponentsFilled()) {
            this.form.markAllAsTouched();
            return;
        }

        const formValue = this.form.value;
        const gradeId = formValue.gradeId;
        
        // Create payload for all components with values
        const payload = this.components
            .filter(comp => {
                const value = this.getComponentControl(`componentValue_${comp.componentId}`)?.value;
                return value !== null && value !== undefined && value !== '';
            })
            .map(comp => ({
                id: this.isEditMode && comp.componentId === this.currentSalaryStructure?.componentId 
                    ? this.currentSalaryStructure?.id : undefined,
                gradeId: gradeId,
                componentId: comp.componentId,
                componentValue: Number(this.getComponentControl(`componentValue_${comp.componentId}`)?.value),
                isVariable: this.getComponentControl(`isVariable_${comp.componentId}`)?.value || false,
                performanceLinked: this.getComponentControl(`performanceLinked_${comp.componentId}`)?.value || false,
                revisionCycle: formValue.revisionCycle,
                effectiveFrom: formValue.effectiveFrom,
                effectiveTo: formValue.effectiveTo
            }));

        if (this.isEditMode) {
            // For edit mode, update the existing record
            this.http.put(`${environment.payrollApiUrl}/api/payRoll/UpdateSalaryStructure/${this.currentSalaryStructure?.id}`, payload[0])
                .subscribe({
                    next: () => {
                        console.log('Updated successfully');
                        this.loadSalaryStructures();
                        this.modalService.dismissAll();
                    },
                    error: (err) => {
                        console.error('Error:', err);
                        this.errorMessage = 'Failed to update salary structure';
                    }
                });
        } else {
            // For add mode, create new records for all components with values
            this.http.post(`${environment.payrollApiUrl}/api/payRoll/AddSalaryStructures`, payload)
                .subscribe({
                    next: () => {
                        console.log('Saved successfully');
                        this.loadSalaryStructures();
                        this.modalService.dismissAll();
                    },
                    error: (err) => {
                        console.error('Error:', err);
                        this.errorMessage = 'Failed to save salary structure';
                    }
                });
        }
    }

    editSalaryStructure(structure: SalaryStructure, content: any): void {
        this.openSalaryStructureModal(content, structure);
    }

    deleteSalaryStructure(id: string): void {
        if (confirm('Are you sure you want to delete this salary structure?')) {
            this.http.delete(`${environment.payrollApiUrl}/api/payRoll/DeleteSalaryStructure/${id}`).subscribe({
                next: () => {
                    this.loadSalaryStructures();
                },
                error: (err) => {
                    this.errorMessage = 'Failed to delete salary structure';
                    console.error(err);
                }
            });
        }
    }

    closeModal(modal: any): void {
        modal.dismiss();
        this.currentStep = 1; // Reset to first step when modal is closed
    }
}