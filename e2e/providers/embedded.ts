export async function loadStripe() {
  return {
    async createEmbeddedCheckoutPage({
      clientSecret,
    }: {
      clientSecret: string
    }) {
      const controls = document.createElement('div')
      for (const paid of [true, false]) {
        const button = document.createElement('button')
        button.textContent = paid ? 'Pay test order' : 'Cancel test payment'
        button.onclick = async () => {
          const response = await fetch('/api/test/payment/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clientSecret, paid }),
          })
          if (!response.ok) {
            const error = document.createElement('div')
            error.id = 'payment-error'
            error.textContent = 'Payment failed'
            document.body.append(error)
            return
          }
          location.assign((await response.json()).url)
        }
        controls.append(button)
      }
      return {
        mount: (container: HTMLElement) => container.append(controls),
        destroy: () => controls.remove(),
      }
    },
  }
}
