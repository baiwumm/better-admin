import { describe, expect, it } from 'vitest'

import { mulberry32 } from '../mulberry32'

describe('mulberry32', () => {
  it('同 seed 产生固定序列', () => {
    const random = mulberry32(20260915)

    expect(Array.from({ length: 8 }, () => random())).toEqual([
      0.3050964171998203,
      0.43469224660657346,
      0.044904847629368305,
      0.3303703763522208,
      0.3282556142657995,
      0.0544730662368238,
      0.34254116914235055,
      0.02776705869473517
    ])
  })
})
