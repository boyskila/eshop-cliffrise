import type { Locale } from '@types'
import { formatPrice } from '@utils/func'
import { createMemo } from 'solid-js'

type Props = {
  amount: number
  lang: Locale
  class?: string
}

export const Price = (props: Props) => {
  const price = createMemo(() => formatPrice(props.amount, props.lang))

  return <span class={props.class}>{price()}</span>
}
