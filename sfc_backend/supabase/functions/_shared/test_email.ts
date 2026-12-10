// Test script for SendGrid email integration
// Run with: deno run --allow-net --env-file=.env test_email.ts

import { sendTransactionalEmail, isEmailServiceConfigured } from './email.ts'
import { EmailMessage } from './email.ts'

async function main() {
  console.log('=== Email Service Configuration Test ===')
  const configured = isEmailServiceConfigured()
  console.log('Email service configured:', configured)
  if (!configured) {
    console.log('No email service configured. Set BREVO_API_KEY, RESEND_API_KEY, or SENDGRID_API_KEY in .env')
    return
  }

  console.log('\n=== Sending Test Email ===')
  const testEmail: EmailMessage = {
    to: Deno.env.get('SENDGRID_TO_EMAIL') ?? 'test@example.com',
    subject: 'Test Email from SFC SendGrid Integration',
    html: `<html><body><h1>Hello from SFC!</h1><p>This is a test email to verify SendGrid integration.</p><p>Timestamp: ${new Date().toISOString()}</p></body></html>`,
  }

  try {
    await sendTransactionalEmail(testEmail)
    console.log('✅ Test email sent successfully!')
  } catch (error) {
    console.error('❌ Failed to send test email:', error)
    if (error instanceof Error) {
      console.error('Error details:', error.message)
    }
  }

  console.log('\n=== Configuration Summary ===')
  const services = []
  if (Deno.env.get('BREVO_API_KEY')) services.push('Brevo')
  if (Deno.env.get('RESEND_API_KEY')) services.push('Resend')
  if (Deno.env.get('SENDGRID_API_KEY')) services.push('SendGrid')
  console.log('Configured services:', services.join(', '))
  console.log('SendGrid from email:', Deno.env.get('SENDGRID_FROM_EMAIL') ?? 'not set')
}

await main()
