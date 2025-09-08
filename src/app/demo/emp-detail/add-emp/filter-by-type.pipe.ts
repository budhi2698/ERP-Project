import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'filterByType',
  standalone: true
})
export class FilterByTypePipe implements PipeTransform {
  transform(components: any[], type: string): any[] {
    if (!components) return [];
    return components.filter(component => component.componentType === type);
  }
}