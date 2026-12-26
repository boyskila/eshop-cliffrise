export async function loadStripe() {
  return {
    async createEmbeddedCheckoutPage({ clientSecret }: { clientSecret: string }) {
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
          if (!response.ok) throw new Error('Unknown test checkout')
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
