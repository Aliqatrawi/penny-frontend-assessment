import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'reviewLabel', standalone: true })
export class ReviewLabelPipe implements PipeTransform {
	transform(value: string): string {
		const words = value.replace(/_/g, ' ').toLowerCase();
		return words.charAt(0).toUpperCase() + words.slice(1);
	}
}
