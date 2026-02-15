import { getWeatherCodeInfo } from './weatherCode'

describe('getWeatherCodeInfo', () => {
  it('maps known code values', () => {
    expect(getWeatherCodeInfo(0)).toEqual({
      label: 'Clear sky',
      sunnyFactor: 1,
    })

    expect(getWeatherCodeInfo(63)).toEqual({
      label: 'Moderate rain',
      sunnyFactor: 0.2,
    })
  })

  it('falls back when code is unknown', () => {
    expect(getWeatherCodeInfo(777)).toEqual({
      label: 'Unknown conditions',
      sunnyFactor: 0.35,
    })
  })
})
