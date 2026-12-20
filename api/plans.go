package main

import (
	"encoding/json"
	"github.com/gofiber/fiber/v2"
	"os"
)

type planSpec struct {
	Name                    string
	Month, Year, StorageMiB int64
}

func plans() ([]planSpec, error) {
	raw, err := os.ReadFile("/plans.json")
	if err != nil {
		raw, err = os.ReadFile("../web/plans.json")
	}
	var list []planSpec
	if err != nil || json.Unmarshal(raw, &list) != nil || len(list) == 0 {
		return nil, fiber.ErrServiceUnavailable
	}
	names := map[string]bool{}
	for _, p := range list {
		if p.Month < 1 || p.Year < 1 || p.Month > 1000000 || p.Year > 12000000 || p.Name == "" || names[p.Name] || p.StorageMiB < 512 || p.StorageMiB > 8192 {
			return nil, fiber.ErrServiceUnavailable
		}
		names[p.Name] = true
	}
	return list, nil
}
func quote(list []planSpec, name string, months int) (int64, error) {
	for _, p := range list {
		if name == p.Name {
			switch months {
			case 1:
				return p.Month * 100, nil
			case 12:
				return p.Year * 100, nil
			}
		}
	}
	return 0, bad("Choose a plan, duration and reason")
}
func storageLimit(name string) (int64, error) {
	if name == "" {
		return 512 << 20, nil
	}
	list, err := plans()
	if err != nil {
		return 0, err
	}
	for _, p := range list {
		if p.Name == name {
			return p.StorageMiB << 20, nil
		}
	}
	return 512 << 20, nil
}
