# Hetzner Cloud Provisioning Guide

**Version:** 1.0
**Last updated:** 2026-05-28
**Time to complete:** 15-20 minutes

---

## Overview

This guide walks through creating a Hetzner Cloud server for deploying Rethlasoft Extract with Coolify.

**What you'll create:**
- Ubuntu 24.04 LTS server
- 4 vCPU, 8GB RAM (CPX31)
- 160GB SSD storage
- Public IPv4 address
- SSH key authentication
- Cost: ~€15/month (~$16/month)

---

## Prerequisites

- Credit card or PayPal account
- SSH key pair (we'll create one if you don't have it)
- Email address for account verification

---

## Step 1: Create Hetzner Account

### 1.1 Sign Up

1. Go to **https://accounts.hetzner.com/signUp**

2. Fill in registration form:
   ```
   Email: your-email@example.com
   Password: [secure password]
   First Name: Your Name
   Last Name: Your Surname
   ```

3. **Accept terms and conditions**

4. Click **"Sign Up"**

5. **Verify email**: Check your inbox for verification email from Hetzner, click the link

### 1.2 Add Payment Method

1. Log in to **https://console.hetzner.cloud**

2. Click **"Billing"** in sidebar

3. Click **"Add Payment Method"**

4. Choose:
   - **Credit Card** (Visa, Mastercard, Amex)
   - **PayPal**
   - **SEPA Direct Debit** (EU only)

5. **Enter payment details** and save

**Note:** Hetzner may charge €0.50-1.00 for verification (refunded later)

---

## Step 2: Create SSH Key (If You Don't Have One)

SSH keys are required to securely access your server.

### 2.1 Check if You Already Have a Key

**macOS/Linux:**
```bash
ls -la ~/.ssh/id_*.pub

# If you see files like:
# id_rsa.pub
# id_ed25519.pub
# You already have a key! Skip to Step 3.
```

**Windows (PowerShell):**
```powershell
dir ~\.ssh\id_*.pub
```

### 2.2 Generate New SSH Key (If Needed)

**macOS/Linux:**
```bash
# Generate Ed25519 key (recommended, more secure)
ssh-keygen -t ed25519 -C "your-email@example.com"

# When prompted:
# Enter file in which to save the key: [Press Enter for default]
# Enter passphrase: [Enter secure passphrase or leave empty]
# Enter same passphrase again: [Repeat passphrase]

# Verify key was created
ls -la ~/.ssh/
# You should see:
# id_ed25519 (private key - never share)
# id_ed25519.pub (public key - this is what we'll upload)
```

**Windows (PowerShell):**
```powershell
# Generate key
ssh-keygen -t ed25519 -C "your-email@example.com"

# Follow same prompts as above
```

### 2.3 Copy Your Public Key

**macOS/Linux:**
```bash
# Display public key
cat ~/.ssh/id_ed25519.pub

# Or copy to clipboard (macOS)
pbcopy < ~/.ssh/id_ed25519.pub

# Or copy to clipboard (Linux with xclip)
xclip -sel clip < ~/.ssh/id_ed25519.pub
```

**Windows (PowerShell):**
```powershell
# Display public key
type ~\.ssh\id_ed25519.pub

# Or copy to clipboard
Get-Content ~\.ssh\id_ed25519.pub | Set-Clipboard
```

**Your public key looks like this:**
```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJqfH... your-email@example.com
```

**Keep this terminal window open** - you'll paste this in the next step.

---

## Step 3: Create Hetzner Cloud Project

### 3.1 Create Project

1. Go to **https://console.hetzner.cloud**

2. Click **"New Project"** button (top right)

3. **Project Name**: `rethla-platform` (or your preferred name)

4. Click **"Add Project"**

5. You'll be redirected to the project dashboard

---

## Step 4: Add SSH Key to Project

### 4.1 Add SSH Key

1. In your project dashboard, click **"Security"** in the left sidebar

2. Click **"SSH Keys"** tab

3. Click **"Add SSH Key"** button

4. **Paste your public key** (from Step 2.3):
   ```
   ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJqfH... your-email@example.com
   ```

5. **Name**: `my-laptop` (or descriptive name like `macbook-pro`, `work-computer`)

6. Click **"Add SSH Key"**

✅ **Success**: You should see your key in the list

---

## Step 5: Create Server (Cloud Instance)

### 5.1 Launch Server Creation Wizard

1. In project dashboard, click **"Servers"** in left sidebar

2. Click **"Add Server"** button (big orange button)

### 5.2 Choose Location

**Recommended locations:**
- **Nuremberg, Germany** (`nbg1`) - Central Europe, good connectivity
- **Helsinki, Finland** (`hel1`) - Northern Europe
- **Ashburn, USA** (`ash`) - US East Coast (if targeting US users)

**Select:** `Nuremberg` (or closest to your target audience)

### 5.3 Choose Image

1. **Image Type**: Keep **"Linux"** selected

2. **Distribution**: Select **"Ubuntu"**

3. **Version**: Select **"Ubuntu 24.04 LTS"** (or latest LTS)

### 5.4 Choose Server Type

1. **Type**: Select **"Shared vCPU"** (cost-effective for starting out)

2. **Plan**: Select **"CPX31"**
   ```
   CPX31 Specifications:
   - 4 vCPU (shared)
   - 8 GB RAM
   - 160 GB SSD
   - 20 TB traffic
   - €15.30/month (~$16.50/month)
   ```

**Alternative options:**
- **CPX21** (2 vCPU, 4GB RAM, €8.90/mo) - Minimum for testing
- **CPX41** (8 vCPU, 16GB RAM, €29.70/mo) - For multiple heavy apps
- **Dedicated vCPU** - For consistent performance (more expensive)

### 5.5 Networking

1. **Networking**: Leave defaults
   - ✅ **Public IPv4** (required)
   - ⬜ Public IPv6 (optional, you can enable)

2. **Firewall**: We'll configure UFW on the server (easier for beginners)

### 5.6 SSH Keys

1. **SSH Keys section**: Check the box next to your SSH key (`my-laptop`)

⚠️ **Important:** If you don't select an SSH key, Hetzner will email you a root password (less secure)

### 5.7 Additional Options

**Volume**: Skip (not needed)

**Cloud-init**: Skip (we'll configure manually)

**Labels**: Optional, you can add:
```
environment: production
app: rethla-extract
```

### 5.8 Server Name

**Name your server:**
```
rethla-platform-01
```

(Use descriptive names if you plan to create multiple servers)

### 5.9 Review and Create

1. **Review** your configuration:
   ```
   Location: Nuremberg (nbg1)
   Image: Ubuntu 24.04 LTS
   Type: CPX31 (4 vCPU, 8 GB RAM)
   SSH Key: my-laptop
   Cost: €15.30/month
   ```

2. Click **"Create & Buy Now"** (big green button)

⏱️ **Server creation takes 30-60 seconds**

---

## Step 6: Access Your Server

### 6.1 Get Server IP Address

1. After creation, you'll see your server in the **Servers** list

2. **Server details** show:
   ```
   Name: rethla-platform-01
   Status: Running (green dot)
   IPv4: 192.0.2.10 (example IP, yours will differ)
   Location: Nuremberg
   ```

3. **Copy the IPv4 address** (you'll use this to SSH)

### 6.2 SSH into Server

**macOS/Linux:**
```bash
# Replace 192.0.2.10 with your actual server IP
ssh root@192.0.2.10

# First time connecting, you'll see:
# The authenticity of host '192.0.2.10' can't be established.
# ED25519 key fingerprint is SHA256:xxxxx...
# Are you sure you want to continue connecting (yes/no)?

# Type: yes

# You should now be logged in:
# root@rethla-platform-01:~#
```

**Windows (PowerShell):**
```powershell
# Same command works in PowerShell
ssh root@192.0.2.10
```

**Windows (PuTTY):**
1. Download PuTTY: https://www.putty.org
2. Open PuTTY
3. **Host Name**: `root@192.0.2.10`
4. **Port**: `22`
5. **Connection type**: SSH
6. Click **"Open"**

✅ **Success**: You're now connected to your server!

---

## Step 7: Initial Server Configuration

### 7.1 Update System

```bash
# Update package lists
apt update

# Upgrade installed packages
apt upgrade -y

# This takes 2-5 minutes
```

### 7.2 Set Hostname

```bash
# Set a friendly hostname
hostnamectl set-hostname rethla-platform

# Verify
hostname
# Output: rethla-platform
```

### 7.3 Configure Firewall

```bash
# Install UFW (Uncomplicated Firewall)
apt install -y ufw

# Allow SSH (IMPORTANT: do this BEFORE enabling firewall)
ufw allow 22/tcp

# Allow HTTP and HTTPS
ufw allow 80/tcp
ufw allow 443/tcp

# Temporarily allow Coolify dashboard (we'll remove this later)
ufw allow 8000/tcp

# Enable firewall
ufw enable

# When prompted: "Command may disrupt existing ssh connections. Proceed with operation (y|n)?"
# Type: y

# Verify rules
ufw status verbose
```

**Expected output:**
```
Status: active

To                         Action      From
--                         ------      ----
22/tcp                     ALLOW       Anywhere
80/tcp                     ALLOW       Anywhere
443/tcp                    ALLOW       Anywhere
8000/tcp                   ALLOW       Anywhere
```

### 7.4 Set Timezone (Optional)

```bash
# Check current timezone
timedatectl

# Set timezone (example: US Eastern)
timedatectl set-timezone America/New_York

# Or Europe/Madrid
timedatectl set-timezone Europe/Madrid

# Or UTC (recommended for servers)
timedatectl set-timezone UTC

# List all timezones
timedatectl list-timezones
```

### 7.5 Enable Automatic Security Updates

```bash
# Install unattended-upgrades
apt install -y unattended-upgrades

# Enable automatic updates
dpkg-reconfigure -plow unattended-upgrades
# Select: Yes
```

---

## Step 8: Verify Server is Ready

### 8.1 Check System Resources

```bash
# Check CPU and RAM
free -h
# Expected: ~8GB total memory

# Check disk space
df -h
# Expected: ~160GB on /dev/sda1

# Check CPU info
lscpu | grep "CPU(s)"
# Expected: 4 CPUs
```

### 8.2 Test Internet Connectivity

```bash
# Test DNS resolution
ping -c 3 google.com

# Test HTTPS
curl -I https://github.com

# Both should work
```

### 8.3 Save Server Details

Create a local file with your server info:

```bash
# On your local machine (not the server)
cat > ~/rethla-server-info.txt << EOF
Server: Hetzner Cloud CPX31
Name: rethla-platform-01
IP: 192.0.2.10
Location: Nuremberg
SSH: ssh root@192.0.2.10
Created: $(date)
Cost: €15.30/month
EOF
```

---

## Step 9: Next Steps

✅ **Your Hetzner server is ready!**

**Now proceed to:**
1. **Install Coolify**: See `docs/coolify-deployment-guide.md` Section 2
2. **Deploy your application**: Follow sections 3-6

**Quick commands for next steps:**
```bash
# Install Coolify (from your server)
curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash

# Access Coolify dashboard
# http://192.0.2.10:8000
```

---

## Cost Management

### Monthly Costs

**Expected costs:**
```
Server (CPX31): €15.30/month
Traffic: €0 (20TB included, overage: €1/TB)
Snapshots: €0.06/GB/month (optional backups)
Floating IP: €1.30/month (optional, for zero-downtime migrations)

Total: €15.30-16.60/month (~$16.50-18/month)
```

### Create Snapshots (Backups)

```bash
# Hetzner Console → Servers → Your Server → Snapshots
# Click "Create Snapshot"
# Name: "before-coolify-install"
# Cost: ~€1/month for ~160GB snapshot
# Recovery: Can restore server to this point
```

**Recommended snapshot schedule:**
- Before major changes (Coolify install, big deploys)
- Weekly for production
- Delete old snapshots to save costs

### Monitor Billing

1. **Hetzner Console → Billing**
2. Check **"Current Usage"**
3. Set up **billing alerts** (optional):
   - Settings → Notifications
   - Alert when monthly cost > €20

---

## Troubleshooting

### Can't SSH into Server

**Problem:** `Connection refused` or `Connection timed out`

**Solutions:**
```bash
# 1. Check server is running in Hetzner Console
#    Status should be "Running" (green)

# 2. Verify IP address is correct
#    Copy IP from Hetzner Console

# 3. Check firewall allows SSH
ufw status | grep 22

# 4. Try from Hetzner Console
#    Servers → Your Server → Console (button)
#    Opens web-based terminal
```

### SSH Key Not Working

**Problem:** `Permission denied (publickey)`

**Solutions:**
```bash
# 1. Verify you added the correct public key to Hetzner
#    Display your public key:
cat ~/.ssh/id_ed25519.pub

# 2. Use password login (if you forgot to add SSH key)
#    Check email from Hetzner for root password

# 3. Add your key manually via Hetzner Console
#    Servers → Your Server → Console
#    Login with password, then:
mkdir -p ~/.ssh
nano ~/.ssh/authorized_keys
# Paste your public key, save (Ctrl+X, Y, Enter)
chmod 600 ~/.ssh/authorized_keys
```

### Server Too Slow

**Problem:** Server is sluggish

**Solutions:**
```bash
# 1. Upgrade server type
#    Hetzner Console → Servers → Your Server → Resize
#    Power off server → Select CPX41 → Confirm
#    (Charged pro-rata, ~2 minutes downtime)

# 2. Check resource usage
htop
# Look for high CPU or RAM usage

# 3. Restart server
reboot
```

### Need to Delete and Start Over

```bash
# Hetzner Console → Servers → Your Server
# Actions (⋮) → Delete
# Type server name to confirm

# Create new server (Step 5)
# Note: You'll get a different IP address
```

---

## Security Best Practices

### 1. Regular Updates

```bash
# Weekly (automate this later)
apt update && apt upgrade -y
```

### 2. Monitor Failed Login Attempts

```bash
# Check for suspicious activity
grep "Failed password" /var/log/auth.log | tail -20
```

### 3. Disable Root Login via Password (Optional)

```bash
# Only allow SSH key authentication
sed -i 's/#PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl restart sshd
```

### 4. Install Fail2Ban (Optional)

```bash
# Auto-ban IPs with multiple failed login attempts
apt install -y fail2ban
systemctl enable fail2ban
systemctl start fail2ban
```

---

## Additional Resources

- **Hetzner Docs**: https://docs.hetzner.com/cloud/
- **Hetzner Status**: https://status.hetzner.com (check for outages)
- **Pricing**: https://www.hetzner.com/cloud
- **Community**: https://community.hetzner.com

---

## Summary Checklist

Before proceeding to Coolify installation:

- [ ] Hetzner account created and verified
- [ ] Payment method added
- [ ] SSH key generated and added to Hetzner
- [ ] Server created (CPX31, Ubuntu 24.04)
- [ ] Can SSH into server: `ssh root@YOUR_IP`
- [ ] System updated: `apt update && apt upgrade -y`
- [ ] Firewall configured: `ufw status` shows rules
- [ ] Hostname set: `hostname` shows `rethla-platform`

**Server IP Address:** `_________________` (write it down!)

**Ready for next step:** Install Coolify (`docs/coolify-deployment-guide.md`)
