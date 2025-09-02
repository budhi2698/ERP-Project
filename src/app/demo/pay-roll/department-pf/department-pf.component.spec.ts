import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DepartmentPfComponent } from './department-pf.component';

describe('DepartmentPfComponent', () => {
  let component: DepartmentPfComponent;
  let fixture: ComponentFixture<DepartmentPfComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DepartmentPfComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DepartmentPfComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
