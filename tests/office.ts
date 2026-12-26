import type { SpeedyOffice } from '@types'

export const office = {
  id: 115,
  name: 'Бургас',
  nameEn: 'Burgas',
  type: 'OFFICE',
  address: {
    fullAddressString: 'ул. Иван Богоров',
    fullAddressStringEn: 'Ivan Bogorov St',
    x: 27.47,
    y: 42.5,
  },
  workingTimeFrom: '09:00',
  workingTimeTo: '18:00',
  workingTimeHalfFrom: '10:00',
  workingTimeHalfTo: '13:00',
} satisfies SpeedyOffice
