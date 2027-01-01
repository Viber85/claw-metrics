/* Win64 ABI: tail-forward all untouched exports without guessing signatures.
 * Only argument registers and XMM0-3 require preservation; the caller's stack
 * arguments and return address remain at their original offsets. */
.text
.p2align 4
.extern xess_resolve
.seh_proc proxy_forward
proxy_forward:
    subq $136, %rsp
    .seh_stackalloc 136
    .seh_endprologue
    movq %rcx, 32(%rsp)
    movq %rdx, 40(%rsp)
    movq %r8, 48(%rsp)
    movq %r9, 56(%rsp)
    movdqu %xmm0, 64(%rsp)
    movdqu %xmm1, 80(%rsp)
    movdqu %xmm2, 96(%rsp)
    movdqu %xmm3, 112(%rsp)
    movl %r10d, %ecx
    call xess_resolve
    movq 32(%rsp), %rcx
    movq 40(%rsp), %rdx
    movq 48(%rsp), %r8
    movq 56(%rsp), %r9
    movdqu 64(%rsp), %xmm0
    movdqu 80(%rsp), %xmm1
    movdqu 96(%rsp), %xmm2
    movdqu 112(%rsp), %xmm3
    addq $136, %rsp
    testq %rax, %rax
    je proxy_missing
    jmp *%rax
proxy_missing:
    movl $-1000, %eax
    ret
.seh_endproc

.globl proxy_export_1
proxy_export_1:
    movl $1, %r10d
    jmp proxy_forward

.globl proxy_export_2
proxy_export_2:
    movl $2, %r10d
    jmp proxy_forward

.globl proxy_export_3
proxy_export_3:
    movl $3, %r10d
    jmp proxy_forward

.globl proxy_export_4
proxy_export_4:
    movl $4, %r10d
    jmp proxy_forward

.globl proxy_export_5
proxy_export_5:
    movl $5, %r10d
    jmp proxy_forward

.globl proxy_export_6
proxy_export_6:
    movl $6, %r10d
    jmp proxy_forward

.globl proxy_export_7
proxy_export_7:
    movl $7, %r10d
    jmp proxy_forward

.globl proxy_export_8
proxy_export_8:
    movl $8, %r10d
    jmp proxy_forward

.globl proxy_export_9
proxy_export_9:
    movl $9, %r10d
    jmp proxy_forward

.globl proxy_export_10
proxy_export_10:
    movl $10, %r10d
    jmp proxy_forward

.globl proxy_export_11
proxy_export_11:
    movl $11, %r10d
    jmp proxy_forward

.globl proxy_export_12
proxy_export_12:
    movl $12, %r10d
    jmp proxy_forward

.globl proxy_export_13
proxy_export_13:
    movl $13, %r10d
    jmp proxy_forward

.globl proxy_export_14
proxy_export_14:
    movl $14, %r10d
    jmp proxy_forward

.globl proxy_export_15
proxy_export_15:
    movl $15, %r10d
    jmp proxy_forward

.globl proxy_export_16
proxy_export_16:
    movl $16, %r10d
    jmp proxy_forward

.globl proxy_export_17
proxy_export_17:
    movl $17, %r10d
    jmp proxy_forward

.globl proxy_export_18
proxy_export_18:
    movl $18, %r10d
    jmp proxy_forward

.globl proxy_export_19
proxy_export_19:
    movl $19, %r10d
    jmp proxy_forward

.globl proxy_export_20
proxy_export_20:
    movl $20, %r10d
    jmp proxy_forward

.globl proxy_export_21
proxy_export_21:
    movl $21, %r10d
    jmp proxy_forward

.globl proxy_export_22
proxy_export_22:
    movl $22, %r10d
    jmp proxy_forward

.globl proxy_export_23
proxy_export_23:
    movl $23, %r10d
    jmp proxy_forward

.globl proxy_export_24
proxy_export_24:
    movl $24, %r10d
    jmp proxy_forward

.globl proxy_export_25
proxy_export_25:
    movl $25, %r10d
    jmp proxy_forward

.globl proxy_export_26
proxy_export_26:
    movl $26, %r10d
    jmp proxy_forward

.globl proxy_export_27
proxy_export_27:
    movl $27, %r10d
    jmp proxy_forward

.globl proxy_export_28
proxy_export_28:
    movl $28, %r10d
    jmp proxy_forward

.globl proxy_export_29
proxy_export_29:
    movl $29, %r10d
    jmp proxy_forward

.globl proxy_export_30
proxy_export_30:
    movl $30, %r10d
    jmp proxy_forward

.globl proxy_export_31
proxy_export_31:
    movl $31, %r10d
    jmp proxy_forward

.globl proxy_export_32
proxy_export_32:
    movl $32, %r10d
    jmp proxy_forward

.globl proxy_export_33
proxy_export_33:
    movl $33, %r10d
    jmp proxy_forward

.globl proxy_export_34
proxy_export_34:
    movl $34, %r10d
    jmp proxy_forward

.globl proxy_export_35
proxy_export_35:
    movl $35, %r10d
    jmp proxy_forward

.globl proxy_export_36
proxy_export_36:
    movl $36, %r10d
    jmp proxy_forward

.globl proxy_export_37
proxy_export_37:
    movl $37, %r10d
    jmp proxy_forward

.globl proxy_export_38
proxy_export_38:
    movl $38, %r10d
    jmp proxy_forward

.globl proxy_export_39
proxy_export_39:
    movl $39, %r10d
    jmp proxy_forward

.globl proxy_export_40
proxy_export_40:
    movl $40, %r10d
    jmp proxy_forward

.globl proxy_export_41
proxy_export_41:
    movl $41, %r10d
    jmp proxy_forward

.globl proxy_export_42
proxy_export_42:
    movl $42, %r10d
    jmp proxy_forward

.globl proxy_export_43
proxy_export_43:
    movl $43, %r10d
    jmp proxy_forward

.globl proxy_export_44
proxy_export_44:
    movl $44, %r10d
    jmp proxy_forward

.globl proxy_export_45
proxy_export_45:
    movl $45, %r10d
    jmp proxy_forward

.globl proxy_export_46
proxy_export_46:
    movl $46, %r10d
    jmp proxy_forward

.globl proxy_export_47
proxy_export_47:
    movl $47, %r10d
    jmp proxy_forward

.globl proxy_export_48
proxy_export_48:
    movl $48, %r10d
    jmp proxy_forward

.globl proxy_export_49
proxy_export_49:
    movl $49, %r10d
    jmp proxy_forward

.globl proxy_export_50
proxy_export_50:
    movl $50, %r10d
    jmp proxy_forward

.globl proxy_export_51
proxy_export_51:
    movl $51, %r10d
    jmp proxy_forward

.globl proxy_export_52
proxy_export_52:
    movl $52, %r10d
    jmp proxy_forward

.globl proxy_export_54
proxy_export_54:
    movl $54, %r10d
    jmp proxy_forward

.globl proxy_export_55
proxy_export_55:
    movl $55, %r10d
    jmp proxy_forward

.globl proxy_export_56
proxy_export_56:
    movl $56, %r10d
    jmp proxy_forward

.globl proxy_export_57
proxy_export_57:
    movl $57, %r10d
    jmp proxy_forward

.globl proxy_export_59
proxy_export_59:
    movl $59, %r10d
    jmp proxy_forward

.globl proxy_export_60
proxy_export_60:
    movl $60, %r10d
    jmp proxy_forward

.globl proxy_export_61
proxy_export_61:
    movl $61, %r10d
    jmp proxy_forward

.globl proxy_export_62
proxy_export_62:
    movl $62, %r10d
    jmp proxy_forward

.globl proxy_export_63
proxy_export_63:
    movl $63, %r10d
    jmp proxy_forward

.globl proxy_export_65
proxy_export_65:
    movl $65, %r10d
    jmp proxy_forward

.globl proxy_export_66
proxy_export_66:
    movl $66, %r10d
    jmp proxy_forward

.globl proxy_export_68
proxy_export_68:
    movl $68, %r10d
    jmp proxy_forward

.globl proxy_export_69
proxy_export_69:
    movl $69, %r10d
    jmp proxy_forward
